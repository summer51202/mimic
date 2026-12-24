import { currencyChoice } from './analysis-params';

const key = (userId: string) => `mimic.analysis.currency.${userId}`;

/** The currency this reader picked last on this device, or `CONVERTED`. */
export function readCurrency(userId: string | null): string | null {
  if (!userId) return null;
  try {
    const value = window.localStorage.getItem(key(userId));
    return value && currencyChoice.test(value) ? value : null;
  } catch { return null; }
}

export function rememberCurrency(userId: string | null, currency: string) {
  if (!userId) return;
  try { window.localStorage.setItem(key(userId), currency); } catch { /* A storage policy cannot prevent the switch. */ }
}
