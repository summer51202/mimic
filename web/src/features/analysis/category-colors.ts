/**
 * Spec 2026-12-24 §3: a colour belongs to a category, never to a rank, so it is the same in every period and chart.
 * The eight were checked for colour blindness, neighbouring difference and contrast as a set; do not add a ninth.
 */
const COLORS: Readonly<Record<string, string>> = {
  'category.food': '#e0742b',
  'category.housing': '#1f9e95',
  'category.transportation': '#2f7fb5',
  'category.entertainment': '#8b5cc7',
  'category.shopping': '#b8860b',
  'category.family': '#e06a8c',
  'category.household': '#2e7d3a',
  'category.utilities': '#9c4a2f',
};
export const OTHER_COLOR = '#a89b8a';

/** Other system categories, the reader's own ones and "uncategorized" are all the grey "Other". */
export function hasOwnColor(systemKey: string | null): systemKey is string {
  return systemKey !== null && Object.hasOwn(COLORS, systemKey);
}
export function categoryColor(systemKey: string | null): string {
  return hasOwnColor(systemKey) ? COLORS[systemKey] : OTHER_COLOR;
}

/** One coloured part of a stacked bar. `id` is null for "Other". */
export interface Part { id: string | null; color: string; amount: bigint }

/** Largest first, with every grey category joined into one "Other" at the end. Parts that are not above zero have no length to draw. */
export function stackParts(lines: ReadonlyArray<{ category_id: string; system_key: string | null; amount: bigint }>): Part[] {
  const zero = BigInt(0);
  const own: Part[] = []; let other = zero;
  for (const line of lines) {
    if (hasOwnColor(line.system_key)) own.push({ id: line.category_id, color: categoryColor(line.system_key), amount: line.amount });
    else other += line.amount;
  }
  own.sort((a, b) => a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : 0);
  return [...own, { id: null, color: OTHER_COLOR, amount: other }].filter(part => part.amount > zero);
}
