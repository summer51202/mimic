import type { AnalysisPeriod } from '@/shared/api/analysis-contracts';
import { intlLocale, type EnabledLocale } from '@/i18n/config';

const zero = BigInt(0);
const size = (value: bigint) => value < zero ? -value : value;
const day = (value: string) => new Date(`${value}T00:00:00Z`);

export function currencyDigits(currency: string): number {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0;
}

/** `value / by`, rounded half away from zero. */
function divide(value: bigint, by: bigint): bigint {
  const rounded = (size(value) * BigInt(2) + by) / (by * BigInt(2));
  return value < zero ? -rounded : rounded;
}

/** Total over days. From 100 units up it is a whole number: cents there are noise. */
export function dailyAverage(total: string, days: number, currency: string): string {
  const unit = BigInt(10) ** BigInt(currencyDigits(currency));
  const exact = divide(BigInt(total), BigInt(days));
  return (size(exact) >= unit * BigInt(100) ? divide(BigInt(total), BigInt(days) * unit) * unit : exact).toString();
}

/** Differences and converted amounts are shown in whole units. */
export function wholeUnits(minor: string, currency: string): string {
  const unit = BigInt(10) ** BigInt(currencyDigits(currency));
  return (divide(BigInt(minor), unit) * unit).toString();
}

export interface Comparison { direction: 'more' | 'less' | 'same'; difference: string; rate: string | null }

/** `rate` is null when there is nothing to divide by, or when it would round to 0%. Less than half a unit apart is the same. */
export function compare(current: string, previous: string, currency: string, locale: EnabledLocale): Comparison {
  const difference = BigInt(current) - BigInt(previous);
  const shown = size(BigInt(wholeUnits(difference.toString(), currency)));
  if (shown === zero) return { direction: 'same', difference: '0', rate: null };
  const ratio = BigInt(previous) > zero ? Number(size(difference)) / Number(BigInt(previous)) : 0;
  return { direction: difference > zero ? 'more' : 'less', difference: shown.toString(),
    rate: ratio >= 0.0005 ? new Intl.NumberFormat(intlLocale(locale), { style: 'percent', maximumFractionDigits: 1 }).format(ratio) : null };
}

/** 21,300 as "21.3k" (zh-TW), "21.3K" (en), or in units of ten thousand (ja); smaller amounts stay whole numbers. */
export function shortAmount(minor: string, currency: string, locale: EnabledLocale): string {
  const value = Math.round(Number(BigInt(minor)) / 10 ** currencyDigits(currency));
  const wide = locale !== 'ja' && Math.abs(value) >= 100_000 && Math.abs(value) < 1_000_000;
  const text = new Intl.NumberFormat(locale === 'ja' ? 'ja-JP' : 'en-US', { notation: 'compact', maximumFractionDigits: wide ? 0 : 1 }).format(value);
  return locale === 'zh-TW' ? text.replace('K', 'k') : text;
}

/** Width or height of a bar. A negative amount (a correction) has no bar; its number still says so. */
export function barShare(value: string, max: bigint): string {
  const amount = BigInt(value);
  return amount <= zero || max <= zero ? '0%' : `${(Number(amount) / Number(max) * 100).toFixed(1)}%`;
}

type Label = (key: 'monthLabel' | 'yearLabel', values: { year: string; month: string }) => string;

/** Between the two days of a week; the only place where the label may wrap. */
export const weekRange = ' – ';

/** A month, a year, or the two days of a week; a week that is not wholly in `today`'s year carries its years. */
export function periodLabel(period: AnalysisPeriod, range: { start: string; end: string; today: string }, locale: EnabledLocale, label: Label): string {
  if (period !== 'week') {
    const month = locale === 'en' ? new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long' }).format(day(range.start)) : String(Number(range.start.slice(5, 7)));
    return label(period === 'month' ? 'monthLabel' : 'yearLabel', { year: range.start.slice(0, 4), month });
  }
  const thisYear = range.today.slice(0, 4);
  const format = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: 'UTC', month: locale === 'en' ? 'short' : 'numeric', day: 'numeric', weekday: 'short',
    ...(range.start.startsWith(thisYear) && range.end.startsWith(thisYear) ? {} : { year: 'numeric' as const }) });
  return `${format.format(day(range.start))}${weekRange}${format.format(day(range.end))}`;
}

/** The compared days of a running period: days of the month, or month and day of the year. */
export function comparedDays(period: AnalysisPeriod, range: { start: string; end: string }, locale: EnabledLocale): string {
  const format = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: 'UTC', month: locale === 'en' ? 'short' : 'numeric', day: 'numeric' });
  const text = (value: string) => period === 'month' ? String(Number(value.slice(8))) : format.format(day(value));
  return range.start === range.end ? text(range.start) : `${text(range.start)}–${text(range.end)}`;
}

/** The label under one trend bar. */
export function trendLabel(period: AnalysisPeriod, start: string, locale: EnabledLocale): string {
  if (period === 'year') return start.slice(0, 4);
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: 'UTC', month: period === 'month' ? 'short' : 'numeric',
    ...(period === 'week' ? { day: 'numeric' as const } : {}) }).format(day(start));
}
