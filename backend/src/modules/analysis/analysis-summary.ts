import { merchantKey, normalizeImportTitle } from '../personal-imports/import-matching';
import type { AnalysisRange, AnalysisScope } from './analysis-period';

export type EntryKind = 'PERSONAL' | 'SHARED';
/** One line of the aggregate query. Amounts are the reader's own; `count` leaves corrections out; `compared` is the part of `amount` up to the last compared day. */
export interface AggregateRow { currency: string; kind: EntryKind; bucket: string; category_id: string; amount: string; compared: string; count: number }
export interface TitleRow { kind: EntryKind; title: string; amount: string; count: number; last_on: string }

export const inScope = (scope: AnalysisScope, kind: EntryKind) => scope === 'all' || (scope === 'personal') === (kind === 'PERSONAL');
const descending = (a: bigint, b: bigint) => (a > b ? -1 : a < b ? 1 : 0);

/** How many records each currency has in this period, both scopes together so that switching scope never switches currency. */
export function currencyCounts(rows: readonly AggregateRow[], start: string, currencies: readonly string[]) {
  return currencies.map(currency => ({ currency,
    count: rows.reduce((sum, row) => row.bucket === start && row.currency === currency ? sum + row.count : sum, 0) }));
}

/** A usual currency is used where the period has records in it, or has none in any currency. */
export function honoursCurrency(counts: ReturnType<typeof currencyCounts>, currency: string): boolean {
  const own = counts.find(item => item.currency === currency);
  return !!own && (own.count > 0 || counts.every(item => item.count === 0));
}

/** The currency with the most records in this period. A tie goes to the larger number of whole units: there are no exchange rates here. */
export function defaultCurrency(rows: readonly AggregateRow[], start: string, currencies: readonly string[]): string {
  const totals = new Map<string, number>();
  for (const row of rows) if (row.bucket === start) totals.set(row.currency, (totals.get(row.currency) ?? 0) + Number(row.amount));
  const units = (currency: string) => (totals.get(currency) ?? 0)
    / 10 ** (new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0);
  return currencyCounts(rows, start, currencies).sort((a, b) => b.count - a.count || units(b.currency) - units(a.currency))[0]?.currency ?? 'TWD';
}

export function summarize(rows: readonly AggregateRow[], range: AnalysisRange, scope: AnalysisScope, currency: string,
  category: (id: string) => { id: string; name: string }) {
  let personal = 0n; let shared = 0n; let previous = 0n; let count = 0;
  const trend = new Map(range.trend.map(start => [start, 0n]));
  const categories = new Map<string, { name: string; personal: bigint; shared: bigint; previous: bigint; current: boolean }>();
  for (const row of rows) {
    if (row.currency !== currency || !inScope(scope, row.kind)) continue;
    const amount = BigInt(row.amount);
    trend.set(row.bucket, (trend.get(row.bucket) ?? 0n) + amount);
    if (row.bucket !== range.start && row.bucket !== range.previousStart) continue;
    const { id, name } = category(row.category_id);
    const line = categories.get(id) ?? { name, personal: 0n, shared: 0n, previous: 0n, current: false };
    categories.set(id, line);
    if (row.bucket === range.previousStart) { previous += BigInt(row.compared); line.previous += BigInt(row.compared); continue; }
    line.current = true; count += row.count;
    if (row.kind === 'PERSONAL') { personal += amount; line.personal += amount; }
    else { shared += amount; line.shared += amount; }
  }
  return {
    summary: { total: (personal + shared).toString(), personal: personal.toString(), shared: shared.toString(), previous_total: previous.toString(), count },
    categories: [...categories].filter(([, line]) => line.current)
      .sort(([a, x], [b, y]) => descending(x.personal + x.shared, y.personal + y.shared) || a.localeCompare(b))
      .map(([category_id, line]) => ({ category_id, name: line.name, personal_minor: line.personal.toString(),
        shared_minor: line.shared.toString(), previous_minor: line.previous.toString() })),
    trend: range.trend.map(start => ({ start, amount_minor: trend.get(start)!.toString() })),
  };
}

export interface TrendCategory { category_id: string; system_key: string | null; amount_minor: string }
/** `detail=2`: every trend amount split by category, largest first. Categories that come to zero are left out, so the parts still add up. */
export function trendCategories(rows: readonly AggregateRow[], range: AnalysisRange, scope: AnalysisScope, currency: string,
  category: (id: string) => { id: string; systemKey: string | null }): TrendCategory[][] {
  const buckets = new Map(range.trend.map(start => [start, new Map<string, { systemKey: string | null; amount: bigint }>()]));
  for (const row of rows) {
    const bucket = buckets.get(row.bucket);
    if (!bucket || row.currency !== currency || !inScope(scope, row.kind)) continue;
    const { id, systemKey } = category(row.category_id);
    bucket.set(id, { systemKey, amount: (bucket.get(id)?.amount ?? 0n) + BigInt(row.amount) });
  }
  return range.trend.map(start => [...buckets.get(start)!].filter(([, line]) => line.amount !== 0n)
    .sort(([a, x], [b, y]) => descending(x.amount, y.amount) || a.localeCompare(b))
    .map(([category_id, line]) => ({ category_id, system_key: line.systemKey, amount_minor: line.amount.toString() })));
}

export interface DayRow { day: string; amount: string; count: number }
/** `detail=2`: one line for every day of the period, days still to come included. */
export function everyDay(rows: readonly DayRow[], range: AnalysisRange) {
  const byDay = new Map(rows.map(row => [row.day, row])); const days = [];
  for (let at = Date.parse(range.start); at < Date.parse(range.endExclusive); at += 86_400_000) {
    const date = new Date(at).toISOString().slice(0, 10); const row = byDay.get(date);
    days.push({ date, amount_minor: row?.amount ?? '0', count: row?.count ?? 0 });
  }
  return days;
}

/** Groups titles the way the import does (branch suffixes dropped) and names a group by its most used title. */
export function topPlaces(rows: readonly TitleRow[], limit = 5) {
  const groups = new Map<string, { amount: bigint; count: number; shared: boolean; titles: Map<string, { count: number; last: string }> }>();
  for (const row of rows) {
    const title = normalizeImportTitle(row.title);
    const key = merchantKey(row.title) || title;
    const group = groups.get(key) ?? { amount: 0n, count: 0, shared: false, titles: new Map() };
    groups.set(key, group);
    group.amount += BigInt(row.amount); group.count += row.count; group.shared ||= row.kind === 'SHARED';
    const seen = group.titles.get(title) ?? { count: 0, last: '' };
    group.titles.set(title, { count: seen.count + row.count, last: row.last_on > seen.last ? row.last_on : seen.last });
  }
  return [...groups].map(([key, group]) => ({ key, ...group,
    name: [...group.titles].sort(([a, x], [b, y]) => y.count - x.count || y.last.localeCompare(x.last) || a.localeCompare(b))[0][0] }))
    .filter(group => group.amount > 0n)
    .sort((a, b) => descending(a.amount, b.amount) || b.count - a.count || a.key.localeCompare(b.key)).slice(0, limit)
    .map(group => ({ name: group.name, count: group.count, amount_minor: group.amount.toString(), has_shared: group.shared }));
}
