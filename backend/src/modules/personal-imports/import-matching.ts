/**
 * Import P1 title matching (spec §5, §6.1). Pure functions only.
 *
 * The comparison key drops a branch suffix ("-信義店", "（市府門市）", " 內湖店") so two visits to the same
 * merchant compare equal. The key is only used to compare and classify; the title the user sees is never rewritten.
 */
const branchWord = /(店|門市|门市|分店|營業所|営業所|branch|store|shop)$/u;

export function normalizeImportTitle(title: string): string {
  return title.replace(/\s+/g, ' ').trim();
}

export function merchantKey(title: string): string {
  let text = title.normalize('NFKC').toLocaleLowerCase('en-US').replace(/\s+/g, ' ').trim();
  // A trailing parenthetical: "星巴克（市府門市）", "Starbucks (Taipei 101)".
  text = text.replace(/\s*\([^()]*\)\s*$/u, '').trim();
  // A dash or underscore and a branch after it: "全家便利商店-信義店". "7-11" and "UBER-TRIP" stay whole: the part
  // before the dash must have two characters or more, and the part after it must be CJK or name a branch.
  const dash = /^(.{2,}?)\s*[-_–—‐－]\s*([^-_–—‐－]+)$/u.exec(text);
  if (dash && (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(dash[2]) || branchWord.test(dash[2]))) text = dash[1].trim();
  // A last space-separated word that names a branch: "家樂福 內湖店".
  const words = text.split(' ');
  if (words.length > 1 && branchWord.test(words[words.length - 1])) words.pop();
  return words.join('').trim();
}

/** Spec §5: the first four characters of the keys are equal, or one key contains the other. */
export function similarTitles(a: string, b: string): boolean {
  const ka = merchantKey(a); const kb = merchantKey(b);
  if (!ka || !kb) return false;
  if (ka.includes(kb) || kb.includes(ka)) return true;
  return ka.length >= 4 && kb.length >= 4 && ka.slice(0, 4) === kb.slice(0, 4);
}

/** Spec §6.1: the same key first; otherwise one key starts the other, or they share the first four characters. */
export function historyMatch(rowTitle: string, recordTitle: string): 'EXACT' | 'PREFIX' | null {
  const a = merchantKey(rowTitle); const b = merchantKey(recordTitle);
  if (!a || !b) return null;
  if (a === b) return 'EXACT';
  const shorter = Math.min(a.length, b.length);
  if (shorter >= 2 && (a.startsWith(b) || b.startsWith(a))) return 'PREFIX';
  if (shorter >= 4 && a.slice(0, 4) === b.slice(0, 4)) return 'PREFIX';
  return null;
}

export interface HistoryRecord { title: string; categoryId: string; tagIds: string[] }

/**
 * Picks the history record for a title. `records` must already be newest first; the newest exact match wins,
 * then the newest prefix match. `usable` lets the caller skip records whose category is no longer active.
 */
export function pickHistory<T extends HistoryRecord>(title: string, records: T[], usable: (record: T) => boolean = () => true) {
  let prefix: T | null = null;
  for (const record of records) {
    const kind = historyMatch(title, record.title);
    if (!kind || !usable(record)) continue;
    if (kind === 'EXACT') return { record, kind } as const;
    prefix ??= record;
  }
  return prefix ? { record: prefix, kind: 'PREFIX' as const } : null;
}
