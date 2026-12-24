import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { BoardRate, RATE_SCALE } from './bot-board';
import { isMoneyCurrency } from './currencies';
import { LOOKBACK_DAYS, RateBook, shiftDay } from './rate-book';
import { RateSource, RateSourceError } from './rate-source';

export interface RateNeed { currency: string; day: string }
interface KnownDay { fetchedAt: Date }
interface Board extends KnownDay { rates: BoardRate[] }

/** One request asks the bank for at most this many days, and stops after BUDGET_MS so that the page never waits for long. */
export const MAX_DAYS_PER_REQUEST = 10;
export const FETCH_TIMEOUT_MS = 3_000;
export const BUDGET_MS = 5_000;
/** After a failure nobody asks the bank again for a while. */
export const PAUSE_MS = 5 * 60_000;
const REFRESH_MS = 60 * 60_000;

const taipeiDay = (at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);

/** A board read after its day was over does not change any more; one read on the day itself is good for an hour. */
export function isSettled(day: string, known: KnownDay | undefined, now: Date): boolean {
  return !!known && (taipeiDay(known.fetchedAt) > day || now.getTime() - known.fetchedAt.getTime() < REFRESH_MS);
}

@Injectable()
export class ExchangeRatesService {
  private readonly logger = new Logger('ExchangeRates');
  private readonly running = new Map<string, Promise<Board>>();
  /** The bank answers requests sent at the same time with a bot check, so there is one line for everybody. */
  private line: Promise<unknown> = Promise.resolve();
  private pausedUntil = 0;

  constructor(private readonly prisma: PrismaService, private readonly source: RateSource) {}

  /** Every stored rate that a day in [from, to] can use. */
  async book(db: Prisma.TransactionClient, from: string, to: string): Promise<RateBook> {
    const book = new RateBook();
    const rows = await db.exchangeRate.findMany({ where: { rateDate: { gte: toDate(shiftDay(from, -LOOKBACK_DAYS)), lte: toDate(to) } } });
    const days = new Map<string, Array<{ currency: string; units: bigint }>>();
    for (const row of rows) {
      const day = row.rateDate.toISOString().slice(0, 10);
      days.set(day, [...days.get(day) ?? [], { currency: row.currency, units: BigInt(row.twdPerUnit.toFixed(RATE_SCALE).replace('.', '')) }]);
    }
    for (const [day, rates] of days) book.set(day, rates);
    return book;
  }

  /**
   * Fetches missing boards for what is about to be converted to `main`, the most important group first. Amounts that have
   * no usable rate at all come before those that only lack their own day's. Never throws: without rates the page still works.
   */
  async ensure(groups: RateNeed[][], main: string): Promise<void> {
    if (!this.source.enabled || !isMoneyCurrency(main)) return;
    try { await this.fill(groups.map(group => this.distinct(group, main)), main); }
    catch (error) { this.logger.warn(`failed reason=${error instanceof RateSourceError ? error.reason : 'STORE'}`); }
  }

  private distinct(needs: RateNeed[], main: string): RateNeed[] {
    const unique = new Map(needs.filter(need => need.currency !== main && isMoneyCurrency(need.currency)).map(need => [`${need.day} ${need.currency}`, need]));
    return [...unique.values()].sort((a, b) => a.day.localeCompare(b.day) || a.currency.localeCompare(b.currency));
  }

  private async fill(groups: RateNeed[][], main: string) {
    const days = groups.flat().map(need => need.day).sort();
    if (!days.length) return;
    const [from, to] = [days[0], days[days.length - 1]];
    const now = new Date(); const today = taipeiDay(now); const deadline = Date.now() + BUDGET_MS;
    const [book, stored] = await Promise.all([this.book(this.prisma, from, to),
      this.prisma.exchangeRateDay.findMany({ where: { rateDate: { gte: toDate(shiftDay(from, -LOOKBACK_DAYS)), lte: toDate(to) } } })]);
    const known = new Map<string, KnownDay>(stored.map(row => [row.rateDate.toISOString().slice(0, 10), row]));
    /** The next day to ask for: back from the expense's day until a settled board has both currencies. */
    const missing = ({ day, currency }: RateNeed) => {
      for (let back = 0; back <= LOOKBACK_DAYS; back += 1) {
        const at = shiftDay(day, -back);
        if (at > today) continue;
        if (!isSettled(at, known.get(at), now)) return at;
        if (book.on(at, currency, main)) return null;
      }
      return null;
    };
    let left = MAX_DAYS_PER_REQUEST;
    for (const anyRate of [true, false]) for (const group of groups) for (const need of group) {
      while (!(anyRate && book.find(need.day, need.currency, main))) {
        const day = missing(need);
        if (!day) break;
        if (left === 0 || Date.now() >= deadline || Date.now() < this.pausedUntil) return;
        left -= 1;
        const board = await this.within(this.day(day), deadline);
        if (!board) return;
        known.set(day, board); book.set(day, board.rates);
      }
    }
  }

  /** Stops waiting at the deadline; the fetch itself goes on and is stored for the next request. */
  private async within(board: Promise<Board>, deadline: number): Promise<Board | null> {
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<null>(resolve => { timer = setTimeout(resolve, Math.max(0, deadline - Date.now()), null); });
    board.catch(() => undefined);
    try { return await Promise.race([board, late]); } finally { clearTimeout(timer); }
  }

  /** Requests that need the same day at the same time share one fetch. */
  private day(day: string): Promise<Board> {
    const running = this.running.get(day);
    if (running) return running;
    const board = this.line.then(() => this.load(day)).finally(() => this.running.delete(day));
    this.running.set(day, board);
    this.line = board.catch(() => undefined);
    return board;
  }

  private async load(day: string): Promise<Board> {
    const rateDate = toDate(day);
    // Another request may have stored it while this one stood in line.
    const stored = await this.prisma.exchangeRateDay.findUnique({ where: { rateDate } });
    if (stored && isSettled(day, stored, new Date())) {
      const rows = await this.prisma.exchangeRate.findMany({ where: { rateDate } });
      return { fetchedAt: stored.fetchedAt, rates: rows.map(row => ({ currency: row.currency, source: row.source as BoardRate['source'],
        units: BigInt(row.twdPerUnit.toFixed(RATE_SCALE).replace('.', '')) })) };
    }
    if (Date.now() < this.pausedUntil) throw new RateSourceError('REFUSED');
    const started = Date.now(); const fetchedAt = new Date();
    let rates: BoardRate[] | null;
    try { rates = await this.source.fetchDay(day, FETCH_TIMEOUT_MS); }
    catch (error) { this.pausedUntil = Date.now() + PAUSE_MS; throw error; }
    this.logger.log(`day=${day} open=${rates !== null} currencies=${rates?.length ?? 0} ms=${Date.now() - started}`);
    const board = { fetchedAt, rates: rates ?? [] };
    await this.store(day, rates !== null, board);
    return board;
  }

  private async store(day: string, open: boolean, { fetchedAt, rates }: Board) {
    const rateDate = toDate(day);
    await this.prisma.$transaction(async tx => {
      // The day's row comes first: it makes a second writer of the same day wait.
      await tx.exchangeRateDay.upsert({ where: { rateDate }, create: { rateDate, open, fetchedAt }, update: { open, fetchedAt } });
      await tx.exchangeRate.deleteMany({ where: { rateDate } });
      await tx.exchangeRate.createMany({ data: rates.map(rate => ({ rateDate, currency: rate.currency, source: rate.source, fetchedAt,
        twdPerUnit: new Prisma.Decimal(rate.units.toString()).div(10 ** RATE_SCALE) })) });
    });
  }
}
