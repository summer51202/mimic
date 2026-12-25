import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FinancialSpacesService } from '../financial-spaces/financial-spaces.service';
import { parseExpenseDate } from '../expense-records/expense-values';
import { resolveCanonical } from '../taxonomy/taxonomy-policy';
import { localizedTermName, resolveUserLocale } from '../taxonomy/term-locale';
import { isMoneyCurrency } from '../exchange-rates/currencies';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { FIRST_RATE_DAY } from '../exchange-rates/rate-source';
import { AnalysisEntriesQueryDto, AnalysisQueryDto } from './dto/analysis.dto';
import { aggregateRows, convert, convertAll, CONVERTED, dayRows, describeConversion, EntryRow, PoolRow, titleRows } from './analysis-conversion';
import { AnalysisPeriod, analysisRange, AnalysisRange, AnalysisScope, periodStart } from './analysis-period';
import { AggregateRow, currencyCounts, honoursCurrency, DayRow, defaultCurrency, EntryKind, everyDay, inScope, summarize, TitleRow, topPlaces, trendCategories } from './analysis-summary';

type Tx = Prisma.TransactionClient;
type Books = Awaited<ReturnType<AnalysisService['books']>>;
export const ANALYSIS_ENTRY_LIMIT = 500;
const EARLIEST = '1900-01-01';

/** Spending analysis (docs/superpowers/specs/2026-12-23-phase-analysis-design.md). Reads only, and only the reader's own share. */
@Injectable()
export class AnalysisService {
  constructor(private readonly prisma: PrismaService, private readonly spaces: FinancialSpacesService,
    private readonly rates: ExchangeRatesService) {}

  async overview(actorId: string, query: AnalysisQueryDto) {
    if (query.currency === CONVERTED) return this.converted(actorId, query);
    const plain = await this.plain(actorId, query);
    return plain ?? this.converted(actorId, query);
  }

  /** In one currency; null when the reader did not pick one and this period is better shown converted. */
  private plain(actorId: string, query: AnalysisQueryDto) {
    return this.read(async tx => {
      const scope = query.scope ?? 'all';
      const books = await this.books(tx, actorId);
      const range = this.range(query, books.today);
      const rows = await tx.$queryRaw<AggregateRow[]>(Prisma.sql`
        WITH entries AS (${this.entriesSql(actorId, books, range.trend[0], range.endExclusive)})
        SELECT s.currency, e.kind, to_char(date_trunc(${query.period}, e.occurred_on::timestamp), 'YYYY-MM-DD') AS bucket, e.category_id,
          SUM(e.amount)::text AS amount, COUNT(*) FILTER (WHERE e.correction_id IS NULL)::int AS count,
          COALESCE(SUM(e.amount) FILTER (WHERE e.occurred_on <= ${range.previousEnd}::date), 0)::text AS compared
        FROM entries e JOIN financial_spaces s ON s.id = e.space_id GROUP BY 1, 2, 3, 4`);
      const counts = currencyCounts(rows, range.start, books.currencies);
      const choice = await this.choice(tx, actorId, query, books, counts, range.end);
      if (choice === CONVERTED) return null;
      const currency = this.currency(query.currency, books) ?? choice ?? defaultCurrency(rows, range.start, books.currencies);
      const [places, pools] = await Promise.all([
        tx.$queryRaw<TitleRow[]>(Prisma.sql`
          WITH entries AS (${this.entriesSql(actorId, books, range.start, range.endExclusive)})
          SELECT e.kind, e.title, SUM(e.amount)::text AS amount, COUNT(*) FILTER (WHERE e.correction_id IS NULL)::int AS count,
            to_char(MAX(e.occurred_on), 'YYYY-MM-DD') AS last_on
          FROM entries e JOIN financial_spaces s ON s.id = e.space_id
          WHERE s.currency = ${currency} ${this.scopeSql(scope)} GROUP BY 1, 2`),
        this.pools(tx, actorId, books, range, currency),
      ]);
      return this.present(tx, actorId, query, books, range, { currency, rows, places, pools,
        counts, shared: books.shared.filter(space => space.currency === currency),
        days: () => this.days(tx, actorId, books, range, scope, currency) });
    });
  }

  /** What `prefer` comes to in this period. */
  private async choice(tx: Tx, actorId: string, { currency, prefer, detail }: AnalysisQueryDto, books: Books, counts: ReturnType<typeof currencyCounts>, end: string) {
    if (currency || !prefer || detail !== '2') return null;
    if (prefer !== CONVERTED && honoursCurrency(counts, prefer)) return prefer;
    const mixed = prefer === CONVERTED ? books.currencies.length > 1 : counts.filter(item => item.count > 0).length > 1;
    if (!mixed || (prefer !== CONVERTED && end < FIRST_RATE_DAY)) return null;
    const { mainCurrency } = await tx.user.findUniqueOrThrow({ where: { id: actorId }, select: { mainCurrency: true } });
    return isMoneyCurrency(mainCurrency) ? CONVERTED : null;
  }

  /**
   * Everything in the reader's main currency, each entry by the rate of its own day (spec 2026-12-25). Only this answer is
   * converted: nothing converted is ever stored. Entries without a rate stay out of every number and are listed instead.
   */
  private async converted(actorId: string, query: AnalysisQueryDto) {
    if (query.detail !== '2') throw new BadRequestException('ANALYSIS_CURRENCY_INVALID');
    const scope = query.scope ?? 'all';
    // Outside the reading transaction: asking for rates may take seconds.
    const wanted = await this.read(async tx => {
      const books = await this.books(tx, actorId); const main = await this.mainCurrency(tx, actorId, books);
      const range = this.range(query, books.today);
      const [entries, pools] = await Promise.all([
        tx.$queryRaw<Array<{ currency: string; day: string }>>(Prisma.sql`
          WITH entries AS (${this.entriesSql(actorId, books, range.trend[0], range.endExclusive)})
          SELECT DISTINCT s.currency, to_char(e.occurred_on, 'YYYY-MM-DD') AS day FROM entries e JOIN financial_spaces s ON s.id = e.space_id
          WHERE s.currency <> ${main}`),
        this.poolRows(tx, actorId, books, range),
      ]);
      return { main, groups: [...range.trend].reverse().map(start => [...entries.filter(row => periodStart(query.period, row.day) === start),
        ...start === range.start ? pools : []]) };
    });
    const pending = await this.rates.ensure(wanted.groups, wanted.main, query.period === 'year' ? 400 : 31);
    return this.read(async tx => {
      const books = await this.books(tx, actorId); const main = await this.mainCurrency(tx, actorId, books);
      const range = this.range(query, books.today);
      const [book, entries, contributions] = await Promise.all([
        this.rates.book(tx, range.trend[0], range.end),
        tx.$queryRaw<EntryRow[]>(Prisma.sql`
          WITH entries AS (${this.entriesSql(actorId, books, range.trend[0], range.endExclusive)})
          SELECT e.kind, s.currency, to_char(e.occurred_on, 'YYYY-MM-DD') AS day, e.category_id, e.title, e.amount::text AS amount, e.correction_id IS NOT NULL AS correction
          FROM entries e JOIN financial_spaces s ON s.id = e.space_id`),
        this.poolRows(tx, actorId, books, range),
      ]);
      const all = convertAll(entries, main, book); const pooled = convertAll(contributions, main, book);
      const shown = all.filter(row => row.day >= range.start && inScope(scope, row.kind));
      const originals = aggregateRows(entries.map(row => ({ ...row, minor: BigInt(row.amount) })), query.period, range);
      const paid = new Map<string, bigint>();
      for (const row of pooled) if (row.minor !== null) paid.set(row.space_id, (paid.get(row.space_id) ?? 0n) + row.minor);
      const answer = await this.present(tx, actorId, query, books, range, { currency: main, rows: aggregateRows(all, query.period, range, main),
        places: titleRows(shown), counts: currencyCounts(originals, range.start, books.currencies), shared: books.shared, days: async () => dayRows(shown),
        pools: books.pooled.filter(space => space.status !== 'ARCHIVED' || contributions.some(row => row.space_id === space.id))
          .map(space => ({ space_id: space.id, name: space.name, amount_minor: (paid.get(space.id) ?? 0n).toString() })) });
      const left = new Map<string, number>();
      for (const row of all) if (row.minor === null && inScope(scope, row.kind)) { const start = periodStart(query.period, row.day); left.set(start, (left.get(start) ?? 0) + 1); }
      return { ...answer, trend: answer.trend.map(item => ({ ...item, unconverted_count: left.get(item.start) ?? 0 })), conversion: describeConversion([...shown, ...pooled], main, pending) };
    });
  }

  /** The answer both ways of reading share. `days` is only asked for when they are part of it. */
  private async present(tx: Tx, actorId: string, query: AnalysisQueryDto, books: Books, range: AnalysisRange, data: {
    currency: string; rows: AggregateRow[]; places: TitleRow[]; pools: Array<{ space_id: string; name: string; amount_minor: string }>;
    counts: ReturnType<typeof currencyCounts>; shared: Books['shared']; days: () => Promise<DayRow[]>;
  }) {
    const scope = query.scope ?? 'all'; const { currency, rows } = data;
    const locale = query.locale ?? await resolveUserLocale(tx, actorId);
    const terms = await this.terms(tx, actorId, books);
    const deduped = scope === 'personal' ? 0 : await tx.expenseRecord.count({ where: {
      spaceId: { in: data.shared.map(space => space.id) }, status: 'ACTIVE',
      occurredOn: { gte: new Date(range.start), lt: new Date(range.endExclusive) },
      sharedAllocations: { some: { userId: actorId, amountMinor: { gt: 0 } } },
      personalReferences: { some: { ownerUserId: actorId, status: 'ACTIVE' } },
    } });
    const base = {
      period: query.period as AnalysisPeriod, scope, currency, currencies: books.currencies,
      range: { start: range.start, end: range.end, days_elapsed: range.daysElapsed, current: range.current, today: books.today },
      previous_range: { start: range.previousStart, end: range.previousEnd },
      currency_counts: data.counts,
      ...summarize(rows, range, scope, currency, id => {
        const canonical = resolveCanonical(id, terms);
        return { id: canonical, name: localizedTermName(terms.get(canonical)!, locale) };
      }),
      places: topPlaces(data.places), pools: data.pools, deduped_count: deduped,
    };
    if (query.detail !== '2') return base;
    const systemKey = (id: string) => terms.get(id)!.systemKey;
    const split = trendCategories(rows, range, scope, currency, id => {
      const canonical = resolveCanonical(id, terms);
      return { id: canonical, systemKey: systemKey(canonical) };
    });
    return { ...base,
      categories: base.categories.map(line => ({ ...line, system_key: systemKey(line.category_id) })),
      trend: base.trend.map((item, index) => ({ ...item, categories: split[index] })),
      days: query.period === 'year' ? [] : everyDay(await data.days(), range),
    };
  }

  /** Converting is offered with two currencies or more, and only to a currency a chest can have. */
  private async mainCurrency(tx: Tx, actorId: string, books: Books) {
    const { mainCurrency } = await tx.user.findUniqueOrThrow({ where: { id: actorId }, select: { mainCurrency: true } });
    if (books.currencies.length < 2 || !isMoneyCurrency(mainCurrency)) throw new BadRequestException('ANALYSIS_CURRENCY_INVALID');
    return mainCurrency;
  }

  private days(tx: Tx, actorId: string, books: Books, range: AnalysisRange, scope: AnalysisScope, currency: string) {
    return tx.$queryRaw<DayRow[]>(Prisma.sql`
      WITH entries AS (${this.entriesSql(actorId, books, range.start, range.endExclusive)})
      SELECT to_char(e.occurred_on, 'YYYY-MM-DD') AS day, SUM(e.amount)::text AS amount, COUNT(*) FILTER (WHERE e.correction_id IS NULL)::int AS count
      FROM entries e JOIN financial_spaces s ON s.id = e.space_id
      WHERE s.currency = ${currency} ${this.scopeSql(scope)} GROUP BY 1`);
  }

  async entries(actorId: string, query: AnalysisEntriesQueryDto) {
    const converted = query.currency === CONVERTED;
    if (converted && query.detail !== '2') throw new BadRequestException('ANALYSIS_CURRENCY_INVALID');
    const currency = converted ? null : query.currency ?? (await this.overview(actorId, query)).currency;
    return this.read(async tx => {
      const books = await this.books(tx, actorId);
      const range = this.range(query, books.today);
      const terms = await this.terms(tx, actorId, books);
      const selected = terms.get(query.category_id);
      if (!selected || selected.kind !== 'CATEGORY') throw new NotFoundException('TAXONOMY_NOT_FOUND');
      const canonical = resolveCanonical(selected.id, terms);
      const ids = [...terms.keys()].filter(id => resolveCanonical(id, terms) === canonical);
      if (!converted) this.currency(query.currency, books);
      const main = converted ? await this.mainCurrency(tx, actorId, books) : null;
      const found = await tx.$queryRaw<Array<{ currency: string; kind: EntryKind; space_id: string; expense_id: string; correction_id: string | null;
        occurred_on: string; title: string; amount_minor: string; total_minor: string | null }>>(Prisma.sql`
        WITH entries AS (${this.entriesSql(actorId, books, range.start, range.endExclusive)})
        SELECT s.currency, e.kind, e.space_id, e.expense_id, e.correction_id, to_char(e.occurred_on, 'YYYY-MM-DD') AS occurred_on, e.title,
          e.amount::text AS amount_minor, e.total::text AS total_minor
        FROM entries e JOIN financial_spaces s ON s.id = e.space_id
        WHERE ${currency === null ? Prisma.sql`TRUE` : Prisma.sql`s.currency = ${currency}`} AND e.category_id = ANY(${ids}::uuid[]) ${this.scopeSql(query.scope ?? 'all')}
        ORDER BY e.occurred_on DESC, e.expense_id DESC, e.correction_id DESC NULLS LAST LIMIT ${ANALYSIS_ENTRY_LIMIT + 1}`);
      const locale = query.locale ?? await resolveUserLocale(tx, actorId);
      const category = { id: canonical, name: localizedTermName(terms.get(canonical)!, locale) };
      const rows = found.slice(0, ANALYSIS_ENTRY_LIMIT); const truncated = found.length > ANALYSIS_ENTRY_LIMIT;
      if (main === null) return { category, currency, entries: rows.map(({ currency: _own, ...row }) => row), truncated };
      // Stored rates only: the list explains numbers that are on the page already.
      const book = await this.rates.book(tx, range.start, range.end);
      const items = rows.map(row => { const amount = { currency: row.currency, day: row.occurred_on, amount: row.amount_minor }; return { row, ...amount, ...convert(amount, main, book) }; });
      const pending = await this.rates.pending([items], main);
      return { category, currency: main, truncated, conversion: describeConversion(items, main, pending),
        entries: items.map(({ row, minor, rate }) => ({ ...row, converted_minor: rate && minor !== null ? minor.toString() : null })) };
    });
  }

  private read<T>(operation: (tx: Tx) => Promise<T>) {
    return this.prisma.$transaction(operation, { isolationLevel: 'RepeatableRead' });
  }

  private range(query: AnalysisQueryDto, today: string) {
    try {
      const anchor = query.anchor ?? today;
      parseExpenseDate(anchor);
      if (anchor < EARLIEST) throw new Error('ANALYSIS_ANCHOR_INVALID');
      return analysisRange(query.period, anchor, today);
    } catch { throw new BadRequestException('ANALYSIS_ANCHOR_INVALID'); }
  }

  private currency(requested: string | undefined, books: Books) {
    if (requested && !books.currencies.includes(requested)) throw new BadRequestException('ANALYSIS_CURRENCY_INVALID');
    return requested;
  }

  /** The reader's own chests (archived ones too) and the group chests they can open today (the `requireParticipant` rule). */
  private async books(tx: Tx, actorId: string) {
    const user = await tx.user.findFirst({ where: { id: actorId, status: 'ACTIVE' }, select: { timezone: true } });
    if (!user) throw new NotFoundException('USER_NOT_FOUND');
    let today: Date;
    try { today = this.spaces.today(user.timezone || 'Asia/Taipei'); } catch { today = this.spaces.today('Asia/Taipei'); }
    const [personal, joined] = await Promise.all([
      tx.financialSpace.findMany({ where: { mode: 'PERSONAL_EXPENSES', ownerUserId: actorId }, select: { id: true, currency: true } }),
      tx.financialSpace.findMany({ where: {
        mode: { in: ['SHARED_EXPENSES', 'POOLED_FUND'] }, participants: { some: { userId: actorId, effectiveTo: null } },
        group: { members: { some: { userId: actorId, status: 'ACTIVE' } } },
      }, select: { id: true, name: true, mode: true, currency: true, status: true, timezone: true, groupId: true,
        participants: { where: { userId: actorId, effectiveTo: null }, select: { effectiveFrom: true } } }, orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
    ]);
    const open = joined.filter(space => space.participants.some(row => row.effectiveFrom <= this.spaces.today(space.timezone)));
    return {
      today: today.toISOString().slice(0, 10), personal,
      shared: open.filter(space => space.mode === 'SHARED_EXPENSES'), pooled: open.filter(space => space.mode === 'POOLED_FUND'),
      currencies: [...new Set([...personal, ...open].map(space => space.currency))].sort(),
    };
  }

  private async terms(tx: Tx, actorId: string, books: Books) {
    const scopes = ['SYSTEM', `PERSONAL:${actorId}`, ...new Set(books.shared.map(space => `GROUP:${space.groupId}`))];
    return new Map((await tx.taxonomyTerm.findMany({ where: { scopeKey: { in: scopes } } })).map(term => [term.id, term]));
  }

  private scopeSql(scope: AnalysisScope) {
    return scope === 'all' ? Prisma.empty : Prisma.sql`AND e.kind = ${scope === 'personal' ? 'PERSONAL' : 'SHARED'}`;
  }

  /**
   * One line per amount the reader carries, for days in [from, to): own chest expenses, own allocations, and own
   * allocations of corrections. Corrections follow readSharedFinancials: each counts on its own date, as a signed
   * difference, and takes its category and title from the expense it corrects. A shared expense linked into a chest
   * (personal_expense_references) has no expense record there, so it is only ever counted as SHARED.
   */
  private entriesSql(actorId: string, books: Books, from: string, to: string) {
    const personal = books.personal.map(space => space.id);
    const shared = books.shared.map(space => space.id);
    return Prisma.sql`
      SELECT 'PERSONAL' AS kind, e.space_id, e.id AS expense_id, NULL::uuid AS correction_id, e.occurred_on, e.title, e.category_id,
        e.amount_minor::numeric AS amount, NULL::numeric AS total
      FROM expense_records e
      WHERE e.space_id = ANY(${personal}::uuid[]) AND e.status = 'ACTIVE' AND e.occurred_on >= ${from}::date AND e.occurred_on < ${to}::date
      UNION ALL
      SELECT 'SHARED', e.space_id, e.id, NULL::uuid, e.occurred_on, e.title, e.category_id, a.amount_minor::numeric, e.amount_minor::numeric
      FROM expense_records e JOIN shared_expense_allocations a ON a.expense_id = e.id AND a.user_id = ${actorId}::uuid AND a.amount_minor > 0
      WHERE e.space_id = ANY(${shared}::uuid[]) AND e.status = 'ACTIVE' AND e.occurred_on >= ${from}::date AND e.occurred_on < ${to}::date
      UNION ALL
      SELECT 'SHARED', c.space_id, e.id, c.id, c.occurred_on, e.title, e.category_id, a.amount_minor::numeric, c.amount_minor::numeric
      FROM shared_corrections c JOIN shared_correction_allocations a ON a.correction_id = c.id AND a.user_id = ${actorId}::uuid AND a.amount_minor <> 0
      JOIN expense_records e ON e.id = c.source_expense_id
      WHERE c.space_id = ANY(${shared}::uuid[]) AND c.occurred_on >= ${from}::date AND c.occurred_on < ${to}::date`;
  }

  /** Own confirmed contributions by the date the fund shows for them (due_on), plus corrections of those contributions by their own date. */
  private async pools(tx: Tx, actorId: string, books: Books, range: AnalysisRange, currency: string) {
    const pools = books.pooled.filter(space => space.currency === currency);
    if (!pools.length) return [];
    const rows = await tx.$queryRaw<Array<{ space_id: string; amount: string }>>(Prisma.sql`
      SELECT space_id, SUM(amount)::text AS amount FROM (${this.paidSql(actorId, pools.map(space => space.id), range)}) paid GROUP BY space_id`);
    const paid = new Map(rows.map(row => [row.space_id, row.amount]));
    return pools.filter(space => space.status !== 'ARCHIVED' || paid.has(space.id))
      .map(space => ({ space_id: space.id, name: space.name, amount_minor: paid.get(space.id) ?? '0' }));
  }

  private paidSql(actorId: string, ids: string[], range: AnalysisRange) {
    return Prisma.sql`
        SELECT c.space_id, o.due_on AS paid_on, c.amount_minor AS amount FROM pooled_contributions c
        JOIN pooled_contribution_occurrences o ON o.id = c.occurrence_id
        WHERE c.space_id = ANY(${ids}::uuid[]) AND c.participant_user_id = ${actorId}::uuid
          AND o.due_on >= ${range.start}::date AND o.due_on < ${range.endExclusive}::date
        UNION ALL
        SELECT x.space_id, x.occurred_on, x.amount_minor FROM pooled_corrections x
        JOIN pooled_contributions c ON c.id = x.source_id AND c.participant_user_id = ${actorId}::uuid
        WHERE x.space_id = ANY(${ids}::uuid[]) AND x.source_kind = 'CONTRIBUTION'
          AND x.occurred_on >= ${range.start}::date AND x.occurred_on < ${range.endExclusive}::date`;
  }

  /** What `pools` adds up, one line per contribution or correction, for every fund. */
  private poolRows(tx: Tx, actorId: string, books: Books, range: AnalysisRange) {
    return tx.$queryRaw<PoolRow[]>(Prisma.sql`
      SELECT p.space_id, s.currency, to_char(p.paid_on, 'YYYY-MM-DD') AS day, p.amount::text AS amount
      FROM (${this.paidSql(actorId, books.pooled.map(space => space.id), range)}) p JOIN financial_spaces s ON s.id = p.space_id`);
  }
}
