import { currencyChoice } from './analysis-params';

/** Holds `<user id>.<currency or CONVERTED>`: the server shows the usual currency at once, and nobody else on this device gets it. */
export const currencyCookie = 'mimic.analysis.currency';
const oldKey = (userId: string) => `${currencyCookie}.${userId}`;

export function rememberedFor(userId: string | null, cookie: string | undefined): string | null {
  const [owner, currency = ''] = (cookie ?? '').split('.');
  return userId && owner === userId && currencyChoice.test(currency) ? currency : null;
}

export function rememberCurrency(userId: string | null, currency: string) {
  if (!userId) return;
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${currencyCookie}=${userId}.${currency}; Max-Age=${60 * 60 * 24 * 365}; Path=/app; SameSite=Lax${secure}`;
}

/** Before 2026-12-25 it was kept in localStorage, out of the server's sight. Moves it once and returns it. */
export function moveOldCurrency(userId: string | null, remembered: string | null): string | null {
  if (!userId) return null;
  try {
    const value = window.localStorage.getItem(oldKey(userId));
    if (value === null) return null;
    window.localStorage.removeItem(oldKey(userId));
    if (remembered || !currencyChoice.test(value)) return null;
    rememberCurrency(userId, value);
    return value;
  } catch { return null; }
}
