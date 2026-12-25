import { RATE_SCALE } from './day-rates';

/** A day without rates uses the last day before it that has some, at most this many days back. */
export const LOOKBACK_DAYS = 7;
const DAY_MS = 86_400_000;
const TWD_UNITS = 10n ** BigInt(RATE_SCALE);

export const shiftDay = (day: string, count: number) => new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);

export interface RatePair { from: bigint; to: bigint; day: string }

/** Rates by day, looked up in memory. */
export class RateBook {
  private readonly days = new Map<string, Map<string, bigint>>();

  /** Replaces what is known of that day. */
  set(day: string, rates: Iterable<{ currency: string; units: bigint }>) {
    this.days.set(day, new Map([...rates].map(rate => [rate.currency, rate.units])));
  }

  has(day: string) { return !!this.days.get(day)?.size; }

  /** Both currencies on one day; TWD is always worth 1. */
  on(day: string, from: string, to: string): RatePair | null {
    const rates = this.days.get(day);
    if (!rates) return null;
    const units = (currency: string) => currency === 'TWD' ? TWD_UNITS : rates.get(currency);
    const [a, b] = [units(from), units(to)];
    return a && b ? { from: a, to: b, day } : null;
  }

  /** From the last day on or before `day` that has rates, at most seven days back. A currency missing there has no rate that day. */
  find(day: string, from: string, to: string): RatePair | null {
    for (let back = 0; back <= LOOKBACK_DAYS; back += 1) {
      const at = shiftDay(day, -back);
      if (this.has(at)) return this.on(at, from, to);
    }
    return null;
  }
}

const digits = new Map<string, number>();
/** Remembered: building a formatter for each of a few thousand amounts takes longer than reading them. */
export function currencyDigits(currency: string): number {
  let known = digits.get(currency);
  if (known === undefined) {
    known = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0;
    digits.set(currency, known);
  }
  return known;
}

/** Minor units to minor units through TWD, rounded once, half away from zero. */
export function convertMinor(amount: bigint, from: string, to: string, pair: Pick<RatePair, 'from' | 'to'>): bigint {
  const over = (amount < 0n ? -amount : amount) * pair.from * 10n ** BigInt(currencyDigits(to));
  const under = pair.to * 10n ** BigInt(currencyDigits(from));
  const rounded = (over * 2n + under) / (under * 2n);
  return amount < 0n ? -rounded : rounded;
}
