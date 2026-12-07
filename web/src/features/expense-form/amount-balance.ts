import { majorToMinorString } from '@/shared/finance/major-to-minor';

export type AmountBalance = {
  state: 'SHORT' | 'OVER' | 'EXACT';
  /** Absolute difference between the total and the entered amounts, in minor units. */
  differenceMinor: string;
  /** Selected rows whose field is still empty, in the order given. */
  emptyIds: string[];
};

function minorOrZero(value: string, currency: string): bigint {
  try {
    return BigInt(majorToMinorString(value, currency));
  } catch (failure) {
    // majorToMinorString rejects zero; a zero row is still a well-formed entry for the running difference.
    if (/^0(?:\.0+)?$/.test(value.trim())) return BigInt(0);
    throw failure;
  }
}

/**
 * Live difference between a total and the amounts entered for the given rows.
 * Returns null while the total or any entered amount cannot be read yet.
 */
export function amountBalance(total: string, values: Readonly<Record<string, string | undefined>>, ids: readonly string[], currency: string): AmountBalance | null {
  let totalMinor: bigint;
  try { totalMinor = BigInt(majorToMinorString(total, currency)); } catch { return null; }
  let sum = BigInt(0);
  const emptyIds: string[] = [];
  for (const id of ids) {
    const value = (values[id] ?? '').trim();
    if (!value) { emptyIds.push(id); continue; }
    try { sum += minorOrZero(value, currency); } catch { return null; }
  }
  const difference = totalMinor - sum;
  return {
    state: difference > BigInt(0) ? 'SHORT' : difference < BigInt(0) ? 'OVER' : 'EXACT',
    differenceMinor: (difference < BigInt(0) ? -difference : difference).toString(),
    emptyIds,
  };
}

export function minorToMajorString(value: string, currency: string): string {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0;
  const raw = value.padStart(digits + 1, '0');
  return digits ? `${raw.slice(0, -digits)}.${raw.slice(-digits)}` : raw;
}

