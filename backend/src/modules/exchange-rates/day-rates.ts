import { Prisma } from '@prisma/client';
import { isFiat } from './currencies';

/** `units` is TWD for one unit of the currency, times 10^RATE_SCALE. Twelve places keep the small ones (rial, dong) exact enough. */
export interface DayRate { currency: string; units: bigint }
export const RATE_SCALE = 12;

/**
 * One day of fawazahmed0/exchange-api: `{ date, twd: { usd: 0.03, … } }`, how much of each currency one TWD buys. Kept the
 * other way round. Anything that is not money in use, or not a positive number, is left out; an answer for another day or
 * without any usable rate is refused as a whole.
 */
export function parseDay(text: string, day: string): DayRate[] {
  const body = JSON.parse(text) as { date?: unknown; twd?: unknown } | null;
  if (!body || body.date !== day || typeof body.twd !== 'object' || body.twd === null) throw new Error('RATES_INVALID');
  const rates: DayRate[] = [];
  for (const [code, value] of Object.entries(body.twd as Record<string, unknown>)) {
    const currency = code.toUpperCase();
    if (!/^[a-z]{3}$/.test(code) || currency === 'TWD' || !isFiat(currency)) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    const units = BigInt(new Prisma.Decimal(1).div(value).toFixed(RATE_SCALE).replace('.', ''));
    if (units > 0n && units < 10n ** 24n) rates.push({ currency, units });
  }
  if (!rates.length) throw new Error('RATES_INVALID');
  return rates;
}
