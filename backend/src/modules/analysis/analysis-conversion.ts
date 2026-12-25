import { convertMinor, RateBook, RatePair } from '../exchange-rates/rate-book';
import { RATE_ORIGIN } from '../exchange-rates/exchange-rates.service';
import { AnalysisPeriod, AnalysisRange, periodStart } from './analysis-period';
import type { AggregateRow, DayRow, EntryKind, TitleRow } from './analysis-summary';

/** The value of `currency` that asks for everything in the reader's main currency. */
export const CONVERTED = 'CONVERTED';

/** One amount the reader carries, on its own day and in its own currency. */
export interface EntryRow { kind: EntryKind; currency: string; day: string; category_id: string; title: string; amount: string; correction: boolean }
export interface PoolRow { space_id: string; currency: string; day: string; amount: string }
/** `minor` is in the main currency; null when no rate was found. `rate` is null for amounts that needed none. */
export interface Conversion { minor: bigint | null; rate: RatePair | null }
type Amount = { currency: string; day: string; amount: string };
export type Converted<T> = T & Conversion;

export function convert(row: Amount, main: string, book: RateBook): Conversion {
  const amount = BigInt(row.amount);
  if (row.currency === main) return { minor: amount, rate: null };
  const rate = book.find(row.day, row.currency, main);
  return { minor: rate && convertMinor(amount, row.currency, main, rate), rate };
}
export const convertAll = <T extends Amount>(rows: readonly T[], main: string, book: RateBook): Converted<T>[] =>
  rows.map(row => ({ ...row, ...convert(row, main, book) }));

/** What the numbers on the page rest on, for the amounts of the period shown. */
export function describeConversion(rows: ReadonlyArray<Converted<Amount>>, main: string, pendingDates: number) {
  const left = new Map<string, bigint>(); const days = new Set<string>(); let converted = 0; let count = 0;
  for (const row of rows) {
    if (row.minor === null) { count += 1; left.set(row.currency, (left.get(row.currency) ?? 0n) + BigInt(row.amount)); }
    else if (row.rate) { converted += 1; days.add(row.rate.day); }
  }
  const sorted = [...days].sort();
  return {
    approximate: true, main_currency: main, source: RATE_ORIGIN, converted_count: converted, pending_dates: pendingDates,
    unconverted: { count, by_currency: [...left].sort(([a], [b]) => a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount: amount.toString() })) },
    oldest_rate_date: sorted[0] ?? null, newest_rate_date: sorted[sorted.length - 1] ?? null,
  };
}

/** The same lines the aggregate query gives, one per entry. Every entry is already rounded, so the sums only add. */
export function aggregateRows(rows: ReadonlyArray<Omit<EntryRow, 'amount'> & { minor: bigint | null }>, period: AnalysisPeriod, range: AnalysisRange, currency?: string): AggregateRow[] {
  return rows.flatMap(row => row.minor === null ? [] : [{ currency: currency ?? row.currency, kind: row.kind, bucket: periodStart(period, row.day), category_id: row.category_id,
    amount: row.minor.toString(), compared: row.day <= range.previousEnd ? row.minor.toString() : '0', count: row.correction ? 0 : 1 }]);
}
export function titleRows(rows: ReadonlyArray<Converted<EntryRow>>): TitleRow[] {
  return rows.flatMap(row => row.minor === null ? [] : [{ kind: row.kind, title: row.title, amount: row.minor.toString(), count: row.correction ? 0 : 1, last_on: row.day }]);
}
export function dayRows(rows: ReadonlyArray<Converted<EntryRow>>): DayRow[] {
  const days = new Map<string, { amount: bigint; count: number }>();
  for (const row of rows) {
    if (row.minor === null) continue;
    const day = days.get(row.day) ?? { amount: 0n, count: 0 };
    days.set(row.day, { amount: day.amount + row.minor, count: day.count + (row.correction ? 0 : 1) });
  }
  return [...days].map(([day, { amount, count }]) => ({ day, amount: amount.toString(), count }));
}
