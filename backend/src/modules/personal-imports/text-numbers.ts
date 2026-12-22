/**
 * Import P2 (spec §3): the numbers a sentence really contains. An amount the model returns is trusted only when it is
 * one of these. Reads Arabic digits (full width too), thousands separators, 3千5, 1.5萬, 2k, and Chinese or Japanese
 * numerals such as 兩百八 (280), 一千二 (1200), 一百零五 (105), 千二百円. Ambiguous text gives every reading.
 * Dates and "7-11" are removed first, so "12/20" cannot vouch for an amount of 20.
 */
const DIGITS: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 壹: 1, 二: 2, 貳: 2, 兩: 2, 两: 2, 三: 3, 參: 3, 四: 4, 肆: 4,
  五: 5, 伍: 5, 六: 6, 陸: 6, 七: 7, 柒: 7, 八: 8, 捌: 8, 九: 9, 玖: 9 };
const UNITS: Record<string, number> = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000, 萬: 10_000, 万: 10_000 };
const NUMERAL = '零〇一壹二貳兩两三參四肆五伍六陸七柒八捌九玖';
const UNIT = '十拾百佰千仟萬万';
const RUN = new RegExp(`(?:\\d[\\d,]*(?:\\.\\d+)?|[${NUMERAL}${UNIT}])+`, 'gu');
const TOKEN = new RegExp(`\\d[\\d,]*(?:\\.\\d+)?|[${NUMERAL}]+|[${UNIT}]`, 'gu');
const CURRENCY = /^\s*(?:元|円|塊|块|圓|圆|yen)/iu;

/** Amounts compare as plain decimals: 95, 95.0 and "95" are the same number. */
export function amountKey(value: number): string { return String(value); }

function withoutDates(text: string): string {
  return text
    .replace(/\d{2,4}[-/.]\d{1,2}[-/.]\d{1,2}/g, ' ')
    .replace(/(?<![\d/])\d{1,2}\/\d{1,2}(?![\d/])/g, ' ')
    .replace(/\d{1,4}\s*年/g, ' ').replace(/\d{1,2}\s*月(?:\s*\d{1,2}\s*[日號号]?)?/g, ' ')
    .replace(/\d{1,2}\s*[日號号]/g, ' ')
    .replace(/\d{1,2}:\d{2}/g, ' ')
    .replace(/7-(?:11|eleven)/gi, ' ');
}

/** One run such as 3千5 or 兩百八; null when it does not read as a single number. */
function readRun(tokens: string[]): number | null {
  let total = 0; let section = 0; let current: number | null = null; let lastUnit = 0; let zero = false;
  for (const token of tokens) {
    const unit = UNITS[token];
    if (unit === 10_000) {
      total += (section + (current ?? 0) || 1) * unit;
      section = 0; current = null; lastUnit = unit; zero = false;
    } else if (unit) {
      section += (current ?? 1) * unit;
      current = null; lastUnit = unit; zero = false;
    } else {
      if (current !== null) return null;
      if (/^\d/.test(token)) current = Number(token.replace(/,/g, ''));
      else {
        zero = /^[零〇]/.test(token) && token.length > 1;
        current = Number([...token].map(char => DIGITS[char]).join(''));
      }
    }
  }
  // A single last digit after a unit counts in the next unit down: 兩百八 is 280 and 一千二 is 1200, but 一百零五 is 105.
  const shorthand = current !== null && current < 10 && Number.isInteger(current) && lastUnit >= 100 && !zero;
  const value = total + section + (current ?? 0) * (shorthand ? lastUnit / 10 : 1);
  return Number(value.toPrecision(15));
}

export function numbersInText(text: string): Set<string> {
  const found = new Set<string>();
  const source = withoutDates(text.normalize('NFKC'));
  for (const match of source.matchAll(RUN)) {
    const tokens = match[0].match(TOKEN) ?? [];
    const after = source.slice(match.index + match[0].length);
    const arabic = tokens.filter(token => /^\d/.test(token));
    for (const token of arabic) {
      if (!token.includes(',')) continue;
      // "95,120" may be one number or two.
      for (const piece of token.split(',')) if (piece) found.add(amountKey(Number(piece)));
    }
    const hasUnit = tokens.some(token => UNITS[token]);
    if (!hasUnit) {
      for (const token of tokens) {
        found.add(amountKey(/^\d/.test(token) ? Number(token.replace(/,/g, '')) : Number([...token].map(char => DIGITS[char]).join(''))));
      }
      if (/^\s*k\b/i.test(after) && arabic.length) found.add(amountKey(Number((Number(arabic.at(-1)!.replace(/,/g, '')) * 1000).toPrecision(15))));
      continue;
    }
    // A unit with no digit is a word (百貨, 千層) unless money follows it (千円).
    if (tokens.length === 1 && !CURRENCY.test(after) && tokens[0] !== '十') continue;
    const value = readRun(tokens);
    if (value !== null) found.add(amountKey(value));
  }
  found.delete('0');
  return found;
}
