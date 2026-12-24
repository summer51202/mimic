import type { Analysis } from '@/shared/api/analysis-contracts';

const zero = BigInt(0);
const size = (value: bigint) => value < zero ? -value : value;

export interface Change { name: string; amount: string }
export interface Summary { top: string | null; up: Change | null; down: Change | null }

/**
 * Spec 2026-12-24 §4.1: the largest category, and the categories that grew and shrank most since the period before.
 * A change under 3% of this period's total is left out. A category without records in this period is not in the answer, so it is never named.
 */
export function summarizePeriod(data: Pick<Analysis, 'summary' | 'categories'>): Summary | null {
  if (!data.summary.count || !data.categories.length) return null;
  const lines = data.categories.map(line => {
    const amount = BigInt(line.personal_minor) + BigInt(line.shared_minor);
    return { name: line.name, amount, change: amount - BigInt(line.previous_minor) };
  });
  const first = lines.reduce((best, line) => line.amount > best.amount ? line : best);
  const top = first.amount > zero ? first.name : null;
  const compared = data.summary.previous_total !== '0' || data.categories.some(line => line.previous_minor !== '0');
  const total = size(BigInt(data.summary.total));
  const strongest = (sign: bigint): Change | null => {
    const found = lines.reduce<(typeof lines)[number] | null>((best, line) => line.change * sign > (best ? best.change * sign : zero) ? line : best, null);
    return compared && found && size(found.change) * BigInt(100) >= total * BigInt(3) ? { name: found.name, amount: size(found.change).toString() } : null;
  };
  const result = { top, up: strongest(BigInt(1)), down: strongest(BigInt(-1)) };
  return result.top || result.up || result.down ? result : null;
}

/** Calendar shade 0–4: nothing spent, then by where the day falls among the quarters of the days with spending. */
export function dayLevels(amounts: readonly string[]): number[] {
  const values = amounts.map(Number);
  const spent = values.filter(value => value > 0).sort((a, b) => a - b);
  const quantile = (share: number) => {
    const at = (spent.length - 1) * share; const low = Math.floor(at);
    return spent[low] + (spent[Math.ceil(at)] - spent[low]) * (at - low);
  };
  const cuts = spent.length ? [quantile(0.25), quantile(0.5), quantile(0.75)] : [];
  return values.map(value => value > 0 ? 1 + cuts.filter(cut => value > cut).length : 0);
}

/** Empty cells before the first day of a month. Weeks start on Sunday in English and on Monday in Chinese and Japanese (spec §4.6). */
export function leadingBlanks(firstDay: string, locale: string): number {
  const weekday = new Date(`${firstDay}T00:00:00Z`).getUTCDay();
  return locale === 'en' ? weekday : (weekday + 6) % 7;
}

/** Start delay in ms: at most 60 between neighbours and 400 in all, so a 400 ms entrance ends within 800 (spec §4.8). */
export function entranceDelay(index: number, count: number): number {
  return Math.round(index * Math.min(60, count > 1 ? 400 / (count - 1) : 0));
}
