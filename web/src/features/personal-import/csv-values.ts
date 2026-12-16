/**
 * Import P1 (spec §4): dates and amounts as banks write them. Pure functions; `today` is the chest's
 * today (YYYY-MM-DD in its time zone).
 */
export interface ImportDate { iso: string; roc: boolean; yearGuessed: boolean }

function validIso(year: number, month: number, day: number): string | null {
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00.000Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === iso ? iso : null;
}

/**
 * YYYY/MM/DD, YYYY-MM-DD, YYYY.MM.DD, YYYYMMDD, ROC YYY/MM/DD (two or three digits, +1911) and MM/DD.
 * MM/DD takes the year closest to today that is not after today. A trailing time is ignored.
 */
export function parseImportDate(raw: string, today: string): ImportDate | null {
  const text = (raw ?? '').normalize('NFKC').trim().replace(/[年月]/g, '/').replace(/日$/, '').split(/[\sT]/)[0]; // i18n-exempt: bank CSV date and currency tokens, not UI copy
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(text))) {
    const iso = validIso(+m[1], +m[2], +m[3]);
    return iso ? { iso, roc: false, yearGuessed: false } : null;
  }
  if ((m = /^(\d{4})(\d{2})(\d{2})$/.exec(text))) {
    const iso = validIso(+m[1], +m[2], +m[3]);
    return iso ? { iso, roc: false, yearGuessed: false } : null;
  }
  if ((m = /^(\d{2,3})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(text))) {
    const iso = validIso(+m[1] + 1911, +m[2], +m[3]);
    return iso ? { iso, roc: true, yearGuessed: false } : null;
  }
  if ((m = /^(\d{1,2})[/.-](\d{1,2})$/.exec(text))) {
    const year = +today.slice(0, 4);
    const thisYear = validIso(year, +m[1], +m[2]);
    if (thisYear && thisYear <= today) return { iso: thisYear, roc: false, yearGuessed: true };
    const lastYear = validIso(year - 1, +m[1], +m[2]);
    return lastYear ? { iso: lastYear, roc: false, yearGuessed: true } : null;
  }
  return null;
}

export function currencyDigits(currency: string): number {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0; }
  catch { return 2; }
}

export type ImportAmount =
  | { kind: 'amount'; minor: string; negative: boolean }
  | { kind: 'empty' }
  | { kind: 'invalid' }
  | { kind: 'precision' };

/**
 * Drops thousands separators, currency signs and spaces, reads full-width digits, treats (123) and -123 as
 * negative, and converts to minor units with the currency's decimals (TWD 2, JPY 0).
 */
export function parseImportAmount(raw: string, currency: string): ImportAmount {
  let text = (raw ?? '').normalize('NFKC').replace(/\s+/g, '');
  if (text === '' || text === '-') return { kind: 'empty' };
  let negative = false;
  if (/^\(.*\)$/.test(text)) { negative = true; text = text.slice(1, -1); }
  text = text.replace(/^(NT\$|NTD|TWD|JPY|USD|US\$|\$|¥|￥)/i, '').replace(/(元|円|NTD|TWD|JPY)$/i, ''); // i18n-exempt: bank CSV date and currency tokens, not UI copy
  if (text.startsWith('-')) { negative = !negative; text = text.slice(1); }
  else if (text.startsWith('+')) text = text.slice(1);
  text = text.replace(/^(NT\$|\$|¥)/i, '');
  if (!/^(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(text)) return { kind: 'invalid' };
  const [whole, fraction = ''] = text.replace(/,/g, '').split('.');
  const digits = currencyDigits(currency);
  const trimmed = fraction.replace(/0+$/, '');
  if (trimmed.length > digits) return { kind: 'precision' };
  const minor = (BigInt(whole) * BigInt(10) ** BigInt(digits) + BigInt(trimmed.padEnd(digits, '0') || '0')).toString();
  if (minor.length > 19 || BigInt(minor) > BigInt('9223372036854775807')) return { kind: 'invalid' };
  return { kind: 'amount', minor, negative };
}

/** Minor units back to the text a person types, for the edit field: 12345 TWD → "123.45". */
export function minorToMajorText(minor: string, currency: string): string {
  const digits = currencyDigits(currency);
  if (!digits) return minor;
  const padded = minor.padStart(digits + 1, '0');
  const whole = padded.slice(0, -digits); const fraction = padded.slice(-digits).replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
}

const currencyWords: Record<string, string> = { 'NT$': 'TWD', NTD: 'TWD', '台幣': 'TWD', '新台幣': 'TWD', '新臺幣': 'TWD', '臺幣': 'TWD', // i18n-exempt: bank CSV date and currency tokens, not UI copy
  '円': 'JPY', '日圓': 'JPY', '日幣': 'JPY', '日元': 'JPY', 'US$': 'USD', '美元': 'USD', '美金': 'USD' }; // i18n-exempt: bank CSV date and currency tokens, not UI copy

/** A currency cell as an ISO code, or null when it is empty or unreadable. */
export function readCurrency(raw: string): string | null {
  const text = (raw ?? '').normalize('NFKC').trim();
  if (!text) return null;
  const upper = text.toUpperCase();
  if (currencyWords[text] ?? currencyWords[upper]) return currencyWords[text] ?? currencyWords[upper];
  return /^[A-Z]{3}$/.test(upper) ? upper : null;
}
