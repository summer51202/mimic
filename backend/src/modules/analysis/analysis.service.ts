import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FinancialSpacesService } from '../financial-spaces/financial-spaces.service';
import { parseExpenseDate } from '../expense-records/expense-values';
import { resolveCanonical } from '../taxonomy/taxonomy-policy';
import { localizedTermName, resolveUserLocale } from '../taxonomy/term-locale';
import { AnalysisEntriesQueryDto, AnalysisOverviewQueryDto, AnalysisQueryDto } from './dto/analysis.dto';
import { AnalysisPeriod, analysisRange, AnalysisRange, AnalysisScope } from './analysis-period';
import { AggregateRow, currencyCounts, DayRow, defaultCurrency, EntryKind, everyDay, summarize, TitleRow, topPlaces, trendCategories } from './analysis-summary';

type Tx = Prisma.TransactionClient;
type Books = Awaited<ReturnType<AnalysisService['books']>>;
export const ANALYSIS_ENTRY_LIMIT = 500;
const EARLIEST = '1900-01-01';

/** Spending analysis (docs/superpowers/specs/2026-12-23-phase-analysis-design.md). Reads only, and only the reader's own share. */
@Injectable()
export class AnalysisService {
  constructor(private readonly prisma: PrismaService, private readonly spaces: FinancialSpacesService) {}

  overview(actorId: string, query: AnalysisOverviewQueryDto) {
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
      const currency = this.currency(query.currency, books) ?? defaultCurrency(rows, range.start, books.currencies);
      const locale = query.locale ?? await resolveUserLocale(tx, actorId);
      const terms = await this.terms(tx, actorId, books);
      const [places, pools, deduped] = await Promise.all([
        tx.$queryRaw<TitleRow[]>(Prisma.sql`
          WITH entries AS (${this.entriesSql(actorId, books, range.start, range.endExclusive)})
          SELECT e.kind, e.title, SUM(e.amount)::text AS amount, COUNT(*) FILTER (WHERE e.correction_id IS NULL)::int AS count,
            to_char(MAX(e.occurred_on), 'YYYY-MM-DD') AS last_on
          FROM entries e JOIN financial_spaces s ON s.id = e.space_id
          WHERE s.currency = ${currency} ${this.scopeSql(scope)} GROUP BY 1, 2`),
        this.pools(tx, actorId, books, range, currency),
        scope === 'personal' ? 0 : tx.expenseRecord.count({ where: {
          spaceId: { in: books.shared.filter(space => space.currency === currency).map(space => space.id) }, status: 'ACTIVE',
          occurredOn: { gte: new Date(range.start), lt: new Date(range.endExclusive) },
          sharedAllocations: { some: { userId: actorId, amountMinor: { gt: 0 } } },
          personalReferences: { some: { ownerUserId: actorId, status: 'ACTIVE' } },
        } }),
      ]);
      const base = {
        period: query.period as AnalysisPeriod, scope, currency, currencies: books.currencies,
        range: { start: range.start, end: range.end, days_elapsed: range.daysElapsed, current: range.current, today: books.today },
        previous_range: { start: range.previousStart, end: range.previousEnd },
        currency_counts: currencyCounts(rows, range.start, books.currencies),
        ...summarize(rows, range, scope, currency, id => {
          const canonical = resolveCanonical(id, terms);
          return { id: canonical, name: localizedTermName(terms.get(canonical)!, locale) };
        }),
        places: topPlaces(places), pools, deduped_count: deduped,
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
        days: query.period === 'year' ? [] : everyDay(await this.days(tx, actorId, books, range, scope, currency), range),
      };
    });
  }

  private days(tx: Tx, actorId: string, books: Books, range: AnalysisRange, scope: AnalysisScope, currency: string) {
    return tx.$queryRaw<DayRow[]>(Prisma.sql`
      WITH entries AS (${this.entriesSql(actorId, books, range.start, range.endExclusive)})
      SELECT to_char(e.occurred_on, 'YYYY-MM-DD') AS day, SUM(e.amount)::text AS amount, COUNT(*) FILTER (WHERE e.correction_id IS NULL)::int AS count
      FROM entries e JOIN financial_spaces s ON s.id = e.space_id
      WHERE s.currency = ${currency} ${this.scopeSql(scope)} GROUP BY 1`);
  }

  async entries(actorId: string, query: AnalysisEntriesQueryDto) {
    const currency = query.currency ?? (await this.overview(actorId, query)).currency;
    return this.read(async tx => {
      const books = await this.books(tx, actorId);
      const range = this.range(query, books.today);
      const terms = await this.terms(tx, actorId, books);
      const selected = terms.get(query.category_id);
      if (!selected || selected.kind !== 'CATEGORY') throw new NotFoundException('TAXONOMY_NOT_FOUND');
      const canonical = resolveCanonical(selected.id, terms);
      const ids = [...terms.keys()].filter(id => resolveCanonical(id, terms) === canonical);
      this.currency(query.currency, books);
      const rows = await tx.$queryRaw<Array<{ kind: EntryKind; space_id: string; expense_id: string; correction_id: string | null;
        occurred_on: string; title: string; amount_minor: string; total_minor: string | null }>>(Prisma.sql`
        WITH entries AS (${this.entriesSql(actorId, books, range.start, range.endExclusive)})
        SELECT e.kind, e.space_id, e.expense_id, e.correction_id, to_char(e.occurred_on, 'YYYY-MM-DD') AS occurred_on, e.title,
          e.amount::text AS amount_minor, e.total::text AS total_minor
        FROM entries e JOIN financial_spaces s ON s.id = e.space_id
        WHERE s.currency = ${currency} AND e.category_id = ANY(${ids}::uuid[]) ${this.scopeSql(query.scope ?? 'all')}
        ORDER BY e.occurred_on DESC, e.expense_id DESC, e.correction_id DESC NULLS LAST LIMIT ${ANALYSIS_ENTRY_LIMIT + 1}`);
      const locale = query.locale ?? await resolveUserLocale(tx, actorId);
      return { category: { id: canonical, name: localizedTermName(terms.get(canonical)!, locale) }, currency,
        entries: rows.slice(0, ANALYSIS_ENTRY_LIMIT), truncated: rows.length > ANALYSIS_ENTRY_LIMIT };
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
    const ids = pools.map(space => space.id);
    const rows = await tx.$queryRaw<Array<{ space_id: string; amount: string }>>(Prisma.sql`
      SELECT space_id, SUM(amount)::text AS amount FROM (
        SELECT c.space_id, c.amount_minor AS amount FROM pooled_contributions c
        JOIN pooled_contribution_occurrences o ON o.id = c.occurrence_id
        WHERE c.space_id = ANY(${ids}::uuid[]) AND c.participant_user_id = ${actorId}::uuid
          AND o.due_on >= ${range.start}::date AND o.due_on < ${range.endExclusive}::date
        UNION ALL
        SELECT x.space_id, x.amount_minor FROM pooled_corrections x
        JOIN pooled_contributions c ON c.id = x.source_id AND c.participant_user_id = ${actorId}::uuid
        WHERE x.space_id = ANY(${ids}::uuid[]) AND x.source_kind = 'CONTRIBUTION'
          AND x.occurred_on >= ${range.start}::date AND x.occurred_on < ${range.endExclusive}::date
      ) paid GROUP BY space_id`);
    const paid = new Map(rows.map(row => [row.space_id, row.amount]));
    return pools.filter(space => space.status !== 'ARCHIVED' || paid.has(space.id))
      .map(space => ({ space_id: space.id, name: space.name, amount_minor: paid.get(space.id) ?? '0' }));
  }
}
