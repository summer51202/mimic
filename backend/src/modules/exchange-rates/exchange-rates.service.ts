import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isFiat } from './currencies';
import { DayRate, RATE_SCALE } from './day-rates';
import { LOOKBACK_DAYS, RateBook, shiftDay } from './rate-book';
import { FIRST_RATE_DAY, RateSource, RateSourceError } from './rate-source';

export interface RateNeed { currency: string; day: string }
interface KnownDay { open: boolean; fetchedAt: Date }
interface Day extends KnownDay { rates: DayRate[] }

/** A page waits this long at most; what is missing then is fetched on in the background. */
export const BUDGET_MS = 6_000;
export const FETCH_TIMEOUT_MS = 4_000;
/** Requests to the source at the same time, for everybody together. */
export const PARALLEL = 4;
/** A day that failed is not asked for again at once, and a run of failures ends the search: the next visit tries again. */
export const RETRY_MS = 10_000;
const FAILURES_IN_A_ROW = 4;
const REFRESH_MS = 60 * 60_000;
export const RATE_ORIGIN = 'FAWAZ';

const taipeiFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' });
const taipeiDay = (at: Date) => taipeiFormat.format(at);
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);
const toUnits = (rate: Prisma.Decimal) => BigInt(rate.toFixed(RATE_SCALE).replace('.', ''));

/** What was published for a day never changes. A day found empty may only be late: for two days it is asked for again every hour, and once after that. */
export function isSettled(day: string, known: KnownDay | undefined, now: Date): boolean {
  return !!known && (known.open || taipeiDay(known.fetchedAt) > shiftDay(day, 1) || now.getTime() - known.fetchedAt.getTime() < REFRESH_MS);
}

/** What one conversion needs, and what is known of it so far. */
class Search {
  readonly failed = new Set<string>();
  constructor(private readonly days: string[], private readonly known: Map<string, KnownDay>, private readonly now: Date) {}

  learn(day: string, found: KnownDay) { this.known.set(day, found); }
  /** The days still to be asked for, most important first: each day itself, or the one before while a day turns out empty. */
  missing(): string[] {
    const today = taipeiDay(this.now); const days = new Set<string>();
    for (const day of this.days) for (let back = 0; back <= LOOKBACK_DAYS; back += 1) {
      const at = shiftDay(day, -back);
      if (at > today) continue;
      if (at < FIRST_RATE_DAY) break;
      const known = this.known.get(at);
      if (!isSettled(at, known, this.now)) { days.add(at); break; }
      if (known!.open) break;
    }
    return [...days];
  }
}

@Injectable()
export class ExchangeRatesService implements OnModuleDestroy {
  private readonly logger = new Logger('ExchangeRates');
  private readonly fetching = new Map<string, Promise<Day>>();
  private readonly searches = new Set<Promise<void>>();
  private readonly failedAt = new Map<string, number>();
  private readonly waiting: Array<() => void> = [];
  private free = PARALLEL;
  private closing = false;

  constructor(private readonly prisma: PrismaService, private readonly source: RateSource) {}

  async onModuleDestroy() { this.closing = true; await this.idle(); }
  /** Resolves when nothing is being fetched in the background any more. */
  async idle() { while (this.searches.size) await Promise.allSettled([...this.searches]); }

  /** Every stored rate that a day in [from, to] can use. */
  async book(db: Prisma.TransactionClient, from: string, to: string): Promise<RateBook> {
    const book = new RateBook();
    const rows = await db.exchangeRate.findMany({ where: { rateDate: { gte: toDate(shiftDay(from, -LOOKBACK_DAYS)), lte: toDate(to) } },
      select: { rateDate: true, currency: true, twdPerUnit: true } });
    const days = new Map<string, DayRate[]>();
    for (const row of rows) {
      const day = toDay(row.rateDate); const rates = days.get(day) ?? [];
      days.set(day, rates); rates.push({ currency: row.currency, units: toUnits(row.twdPerUnit) });
    }
    for (const [day, rates] of days) book.set(day, rates);
    return book;
  }

  /**
   * Fetches the missing days of what is about to be converted to `main`, the most important group first, and waits for at
   * most `limit` of them and BUDGET_MS. The rest goes on in the background. Returns how many days are still missing.
   * Never throws: without rates the page still works.
   */
  async ensure(groups: RateNeed[][], main: string, limit: number): Promise<number> {
    try {
      const search = await this.search(groups, main);
      if (!search?.missing().length || this.closing) return 0;
      let timer: NodeJS.Timeout | undefined; let enough!: () => void;
      const shown = new Promise<void>(resolve => { enough = resolve; timer = setTimeout(resolve, BUDGET_MS); });
      const run = this.run(search, limit, enough).catch(() => this.logger.warn('failed reason=STORE')).finally(() => this.searches.delete(run));
      this.searches.add(run);
      try { await Promise.race([run, shown]); } finally { clearTimeout(timer); }
      return search.missing().length;
    } catch { this.logger.warn('failed reason=STORE'); return 0; }
  }

  /** How many days are still missing; asks for nothing. */
  async pending(groups: RateNeed[][], main: string): Promise<number> {
    return (await this.search(groups, main))?.missing().length ?? 0;
  }

  private async search(groups: RateNeed[][], main: string): Promise<Search | null> {
    if (!this.source.enabled || !isFiat(main)) return null;
    // One request brings every currency, so only the days count: the latest first within a group.
    const days = [...new Set(groups.flatMap(group => group.filter(need => need.currency !== main && isFiat(need.currency)).map(need => need.day).sort().reverse()))];
    if (!days.length) return null;
    const sorted = [...days].sort();
    const stored = await this.prisma.exchangeRateDay.findMany({ where: { rateDate: { gte: toDate(shiftDay(sorted[0], -LOOKBACK_DAYS)), lte: toDate(sorted[sorted.length - 1]) } } });
    return new Search(days, new Map(stored.map(row => [toDay(row.rateDate), row])), new Date());
  }

  private async run(search: Search, limit: number, enough: () => void) {
    const started = Date.now(); let found = 0; let failures = 0; let reason = '';
    const stopped = () => this.closing || failures >= FAILURES_IN_A_ROW;
    // An empty day sends the search one day back, so the list is made again until nothing is left.
    for (let left = this.open(search); left.length && !stopped(); left = this.open(search)) {
      await Promise.all(Array.from({ length: PARALLEL }, async () => {
        while (left.length && !stopped()) {
          const day = left.shift()!;
          try { search.learn(day, await this.day(day)); failures = 0; found += 1; if (found >= limit) enough(); }
          catch (error) { if (!(error instanceof RateSourceError)) throw error; search.failed.add(day); failures += 1; reason = error.reason; }
        }
      }));
    }
    this.logger.log(`days=${found} failed=${search.failed.size}${reason && ` reason=${reason}`} ms=${Date.now() - started}`);
  }

  private open(search: Search) {
    const recent = Date.now() - RETRY_MS;
    return search.missing().filter(day => !search.failed.has(day) && (this.failedAt.get(day) ?? 0) < recent);
  }

  /** Requests that need the same day at the same time share one fetch. */
  private day(day: string): Promise<Day> {
    const running = this.fetching.get(day);
    if (running) return running;
    const found = this.load(day).finally(() => this.fetching.delete(day));
    this.fetching.set(day, found);
    return found;
  }

  private async load(day: string): Promise<Day> {
    if (this.free > 0) this.free -= 1; else await new Promise<void>(resolve => this.waiting.push(resolve));
    try {
      // Another search may have stored it while this one waited.
      const stored = await this.prisma.exchangeRateDay.findUnique({ where: { rateDate: toDate(day) } });
      if (stored && isSettled(day, stored, new Date())) return { ...stored, rates: [] };
      const fetchedAt = new Date(); let rates: DayRate[] | null;
      try { rates = await this.source.fetchDay(day, FETCH_TIMEOUT_MS); }
      catch (error) { this.failedAt.set(day, Date.now()); throw error; }
      this.failedAt.delete(day);
      const found = { open: rates !== null, fetchedAt, rates: rates ?? [] };
      await this.store(day, found);
      return found;
    } finally { const next = this.waiting.shift(); if (next) next(); else this.free += 1; }
  }

  private async store(day: string, { open, fetchedAt, rates }: Day) {
    const rateDate = toDate(day);
    await this.prisma.$transaction(async tx => {
      // The day's row comes first: it makes a second writer of the same day wait. Rates once stored are never replaced.
      const kept = await tx.exchangeRateDay.findUnique({ where: { rateDate } });
      if (kept?.open) return;
      await tx.exchangeRateDay.upsert({ where: { rateDate }, create: { rateDate, open, fetchedAt }, update: { open, fetchedAt } });
      await tx.exchangeRate.createMany({ skipDuplicates: true, data: rates.map(rate => ({ rateDate, currency: rate.currency, source: RATE_ORIGIN, fetchedAt,
        twdPerUnit: new Prisma.Decimal(rate.units.toString()).div(`1e${RATE_SCALE}`) })) });
    });
  }
}
