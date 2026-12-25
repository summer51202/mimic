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

// Fix round 7: a number before 日圓 or 日元 is money, but 12 日元旦 and 12 日元宵 are days (80 日元宵夜 is money again).
const YUAN = '元(?!旦|宵(?!夜))';
const MONTH_DAY = new RegExp(`\\d{1,2}\\s*月(?:\\s*\\d{1,2}(?!\\d)(?!\\s*日(?:[圓圆幣币]|${YUAN}))\\s*[日號号]?)?`, 'gu');
const DAY = new RegExp(`\\d{1,2}\\s*(?:日(?!${YUAN}|[圓圆幣币])|[號号])`, 'gu');

function withoutDates(text: string): string {
  return text
    .replace(/\d{2,4}[-/.]\d{1,2}[-/.]\d{1,2}/g, ' ')
    .replace(/(?<![\d/])\d{1,2}\/\d{1,2}(?![\d/])/g, ' ')
    // "50 日圓" is an amount, not the 50th.
    .replace(/\d{1,4}\s*年/g, ' ').replace(MONTH_DAY, ' ')
    .replace(DAY, ' ')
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

interface NumberRun { keys: Set<string>; start: number; end: number }

function numberRuns(source: string): NumberRun[] {
  const runs: NumberRun[] = [];
  for (const match of source.matchAll(RUN)) {
    const tokens = match[0].match(TOKEN) ?? [];
    const found = new Set<string>();
    runs.push({ keys: found, start: match.index, end: match.index + match[0].length });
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
  for (const run of runs) run.keys.delete('0');
  return runs.filter(run => run.keys.size);
}

export function numbersInText(text: string): Set<string> {
  return new Set(numberRuns(withoutDates(text.normalize('NFKC'))).flatMap(run => [...run.keys]));
}

/**
 * Fix rounds 5 and 6: the words and signs that name a currency, used for personal and shared sentences alike. ¥ and 元 are
 * used in more than one place: in a chest of one of those currencies they mean its own, otherwise the first one.
 */
const CURRENCY_WORDS: ReadonlyArray<readonly [string[], string]> = [
  [['TWD'], '新台幣|新臺幣|台幣|臺幣|TWD|NTD|NT\\$'], [['USD'], '美金|美元|USD|US\\$'], [['JPY'], '日圓|日元|日幣|円|JPY|yen'],
  [['EUR'], '歐元|EUR|€'], [['CNY'], '人民幣|RMB|CNY'], [['HKD'], '港幣|HKD|HK\\$'], [['KRW'], '韓元|韓幣|KRW|₩'],
  [['JPY', 'CNY'], '¥'], [['TWD', 'CNY', 'HKD'], '元'],
];
const ANY_CURRENCY = CURRENCY_WORDS.map(([, words]) => words).join('|');
// Before a number 元 is the end of another word (狀元 100). After one it is money, but not in "2 元宵" or "1 元旦".
const BEFORE_AMOUNT = CURRENCY_WORDS.filter(([, words]) => words !== '元').map(([, words]) => words).join('|');
// Letters on either side make it another word; "50美金" and "5 塊美金" are both read.
const CURRENCY_AFTER = new RegExp(`^(?:\\s*k(?![a-z]))?\\s*(?:元|塊|块)?\\s*(${ANY_CURRENCY})(?![a-z])(?<!元(?=旦|宵(?!夜)))`, 'iu');
const CURRENCY_BEFORE = new RegExp(`(?<![a-z])(${BEFORE_AMOUNT})\\s*[:：]?\\s*\\$?\\s*$`, 'iu');
function currencyCode(word: string, own?: string): string {
  const codes = CURRENCY_WORDS.find(([, words]) => new RegExp(`^(?:${words})$`, 'iu').test(word))![0];
  return own && codes.includes(own) ? own : codes[0];
}

/**
 * For each amount key, the currency written beside it at each place it occurs, in text order; null where none is written.
 * A word between two numbers belongs to the one before it ("5 USD 100"), unless that one already has its own.
 * `own` is the chest's currency, for the signs that several currencies share.
 */
export function currenciesInText(text: string, own?: string): Map<string, Array<string | null>> {
  const source = withoutDates(text.normalize('NFKC'));
  const found = new Map<string, Array<string | null>>();
  let taken = 0;
  for (const run of numberRuns(source)) {
    const before = CURRENCY_BEFORE.exec(source.slice(taken, run.start));
    const after = before ? null : CURRENCY_AFTER.exec(source.slice(run.end));
    if (after) taken = run.end + after[0].length; else taken = run.end;
    const word = before?.[1] ?? after?.[1];
    for (const key of run.keys) found.set(key, [...found.get(key) ?? [], word ? currencyCode(word, own) : null]);
  }
  return found;
}

const TITLE_START = new RegExp(`^\\s*(${ANY_CURRENCY})(?![a-z])`, 'iu');
const TITLE_END = new RegExp(`(?<![a-z])(${ANY_CURRENCY})\\s*$`, 'iu');
const WORD_CHAR = /[\p{L}\p{N}]/u;

/**
 * Fix round 6: the title without a currency left at either end ("晚餐 美金", from "晚餐 50 美金"). A word that is joined to
 * the rest of the title stays when the text has it joined in the same way: 元宵, 狀元 and 換美金 are names, not leftovers.
 */
export function withoutCurrency(title: string, text: string): string {
  const source = text.normalize('NFKC').toLowerCase();
  let rest = title.normalize('NFKC').trim(); let changed = false;
  // Codes and signs are never part of a name; Chinese words may be.
  const joined = (word: string, neighbour: string | undefined, piece: string) =>
    /\p{Script=Han}/u.test(word) && !!neighbour && WORD_CHAR.test(neighbour) && source.includes(piece.toLowerCase());
  for (;;) {
    const start = TITLE_START.exec(rest); const end = TITLE_END.exec(rest);
    const left = end ? [...rest.slice(0, end.index)].at(-1) : undefined;
    const right = start ? [...rest.slice(start[0].length)][0] : undefined;
    if (end && !joined(end[1], left, left + end[1])) rest = rest.slice(0, end.index).trim();
    else if (start && !joined(start[1], right, start[1] + right)) rest = rest.slice(start[0].length).trim();
    else break;
    changed = true;
  }
  return changed ? rest : title;
}
