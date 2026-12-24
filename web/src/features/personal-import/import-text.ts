import { displayTitle, defaultChecked, TITLE_LIMIT, type ImportCandidate, type ImportFlag } from './import-candidates';

/**
 * Import P2 (docs/superpowers/specs/2026-12-22-phase-import-p2-design.md): the sentence step and AI categories.
 * Pure functions plus the small browser storage they need. Storage failures are ignored.
 */
export const TEXT_LIMIT = 1000;
export const TEXT_NAME_LIMIT = 30;
export const SUGGEST_LIMIT = 50;
const ACK_KEY = 'mimic.importAiNotice';
export const textDraftKey = (spaceId: string) => `mimic.importText.${spaceId}`;

export type TextFlag = 'AMOUNT_MISSING' | 'AMOUNT_PRECISION' | 'AMOUNT_UNVERIFIED' | 'DATE_ASSUMED' | 'DATE_INVALID' | 'DATE_FUTURE'
  | 'REFUND_OR_INCOME' | 'TITLE_MISSING' | 'CURRENCY_MISMATCH';
const FLAGS: Record<TextFlag, ImportFlag> = {
  AMOUNT_MISSING: 'amount', AMOUNT_PRECISION: 'precision', AMOUNT_UNVERIFIED: 'amountUnverified', DATE_ASSUMED: 'dateAssumed',
  DATE_INVALID: 'date', DATE_FUTURE: 'futureDate', REFUND_OR_INCOME: 'refundOrIncome', TITLE_MISSING: 'title',
  CURRENCY_MISMATCH: 'currency',
};

export interface TextRow {
  row: number; occurred_on: string | null; title: string; amount_minor: string | null; category_id: string; tag_ids: string[];
  source: 'HISTORY' | 'KEYWORD' | 'NONE' | 'AI'; reason_key: 'HISTORY_EXACT' | 'HISTORY_PREFIX' | 'KEYWORD' | 'NONE' | 'AI';
  reason_params: Record<string, string>; flags: TextFlag[];
  duplicate_of?: { occurred_on: string; title: string; amount_minor: string };
}

/** The server's rows as review candidates, with the default ticks of the import rules. */
export function textCandidates(rows: TextRow[], text: string): ImportCandidate[] {
  return rows.map(row => {
    const flags = row.flags.map(flag => FLAGS[flag]);
    if (row.duplicate_of) flags.push('existingDuplicate');
    const candidate: ImportCandidate = { row: row.row, occurred_on: row.occurred_on ?? '', title: row.title, amount_minor: row.amount_minor ?? '',
      category_id: row.category_id, tag_ids: row.tag_ids, source: row.source, reason_key: row.reason_key, reason_params: row.reason_params,
      flags, checked: false, original: text,
      ...(row.duplicate_of ? { duplicate_of: { occurred_on: row.duplicate_of.occurred_on, title: row.duplicate_of.title, amount_minor: row.duplicate_of.amount_minor } } : {}) };
    candidate.checked = defaultChecked(candidate);
    return candidate;
  });
}

/** The batch name: the first 30 characters of the sentence, on one line. */
export function textName(text: string) { return Array.from(displayTitle(text)).slice(0, TEXT_NAME_LIMIT).join(''); }

function untouched(candidate: ImportCandidate, uncategorizedId: string) {
  return candidate.category_id === uncategorizedId && candidate.source !== 'USER';
}

/** What one AI press covers: up to 50 different names, and the rows that carry them. Names already asked about are left out. */
export function suggestTargets(candidates: ImportCandidate[], uncategorizedId: string, asked: ReadonlySet<string>) {
  const titles = new Set<string>(); let rows = 0;
  for (const candidate of candidates) {
    const title = displayTitle(candidate.title);
    if (!untouched(candidate, uncategorizedId) || !title || title.length > TITLE_LIMIT || asked.has(title)) continue;
    if (!titles.has(title) && titles.size >= SUGGEST_LIMIT) continue;
    titles.add(title); rows += 1;
  }
  return { titles: [...titles], rows };
}

/** Fills only rows that are still uncategorized, that the reader did not set, and whose name is still the one sent. */
export function applySuggestions(candidates: ImportCandidate[], suggestions: { title: string; category_id: string | null }[], uncategorizedId: string) {
  const byTitle = new Map(suggestions.map(item => [item.title, item.category_id]));
  let changed = 0;
  const next = candidates.map(candidate => {
    const category = byTitle.get(displayTitle(candidate.title));
    if (!category || !untouched(candidate, uncategorizedId)) return candidate;
    changed += 1;
    return { ...candidate, category_id: category, source: 'AI' as const, reason_key: 'AI' as const, reason_params: {} };
  });
  return { candidates: next, changed };
}

export type AiErrorKey = 'limit' | 'unavailable' | 'archived';
export function aiErrorKey(code: string): AiErrorKey {
  return code === 'AI_DAILY_LIMIT' ? 'limit' : code === 'SPACE_ARCHIVED' ? 'archived' : 'unavailable';
}

export function readStored(key: string) { try { return window.localStorage.getItem(key); } catch { return null; } }
export function writeStored(key: string, value: string | null) {
  try { if (value === null) window.localStorage.removeItem(key); else window.localStorage.setItem(key, value); } catch { /* full or blocked */ }
}
export const loadText = (spaceId: string) => (readStored(textDraftKey(spaceId)) ?? '').slice(0, TEXT_LIMIT);
export const saveText = (spaceId: string, text: string) => writeStored(textDraftKey(spaceId), text.trim() ? text : null);
export const loadNoticeSeen = () => readStored(ACK_KEY) === '1';
export const saveNoticeSeen = () => writeStored(ACK_KEY, '1');
