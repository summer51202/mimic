import { parseImportAmount, parseImportDate } from './csv-values';

/** Column indexes; -1 means "none". `currency` is found by its header only. */
export interface ImportMapping { date: number; amount: number; title: number; income: number; currency: number }

const has = (pattern: RegExp, header: string) => pattern.test(header.normalize('NFKC'));

/**
 * The prototype's scoring (spec §4): the date column is the one most cells read as dates (date-like headers
 * +, posting-date headers −); the amount column the one most cells read as numbers (amount/debit headers +,
 * deposit/balance headers −); the title column the longest text that is neither (description/merchant
 * headers +). A deposit column becomes the skipped deposit column.
 */
export function guessMapping(header: string[], rows: string[][], today: string, currency: string): ImportMapping {
  const n = header.length;
  const sample = rows.slice(0, 200);
  const score = { date: [] as number[], amount: [] as number[], title: [] as number[] };
  let income = -1; let currencyColumn = -1;
  for (let c = 0; c < n; c++) {
    const h = header[c] ?? '';
    const values = sample.map(row => row[c] ?? '');
    const filled = values.filter(value => value.trim() !== '');
    const total = Math.max(values.length, 1);
    const dateRate = values.filter(value => parseImportDate(value, today)).length / total;
    const numberRate = filled.length ? filled.filter(value => parseImportAmount(value, currency).kind === 'amount').length / filled.length : 0;
    const avgLength = filled.reduce((sum, value) => sum + value.length, 0) / Math.max(filled.length, 1);
    score.date.push(dateRate + (has(/交易|消費|日期|日付|利用日|取引日|date/i, h) ? 0.5 : 0) - (has(/入帳|記帳|入金日|計上日|posting|posted/i, h) ? 0.3 : 0)); // i18n-exempt: bank CSV header words, not UI copy
    score.amount.push(numberRate - (dateRate > 0.5 ? 2 : 0) - (filled.length === 0 ? 1 : 0)
      + (has(/金額|支出|提款|amount|出金|debit|withdrawal/i, h) ? 0.5 : 0) - (has(/存入|收入|餘額|balance|残高|入金|credit/i, h) ? 1 : 0)); // i18n-exempt: bank CSV header words, not UI copy
    score.title.push((numberRate < 0.5 && dateRate < 0.5 ? avgLength / 10 : 0)
      + (has(/明細|摘要|說明|名稱|商店|description|memo|merchant|内容|摘要|店名/i, h) ? 1 : 0)); // i18n-exempt: bank CSV header words, not UI copy
    if (income < 0 && has(/存入|收入|入金|deposit|credit/i, h)) income = c; // i18n-exempt: bank CSV header words, not UI copy
    if (currencyColumn < 0 && has(/幣別|幣種|币种|currency|通貨/i, h)) currencyColumn = c; // i18n-exempt: bank CSV header words, not UI copy
  }
  const best = (values: number[], exclude: number[] = []) => {
    let index = -1; let top = -Infinity;
    values.forEach((value, i) => { if (!exclude.includes(i) && value > top) { top = value; index = i; } });
    return index;
  };
  const date = best(score.date);
  const amount = best(score.amount, [date, income]);
  const title = best(score.title, [date, amount, income]);
  return { date, amount, title, income, currency: currencyColumn };
}

/** Spec §4: the template key is a hash of the header cells and the column count. */
export function templateKey(header: string[]): string {
  const text = `${header.length}\u0001${header.map(cell => cell.trim()).join('\u0001')}`;
  let h1 = 0x811c9dc5; let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ code, 0x5bd1e995) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}
