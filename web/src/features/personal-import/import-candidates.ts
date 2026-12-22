import { parseImportAmount, parseImportDate, readCurrency } from './csv-values';
import type { ImportMapping } from './import-mapping';

/**
 * Import P1 candidates and default ticks (spec §5). A candidate is plain JSON so the review list can be saved
 * as a draft. Errors block the tick until the row is fixed; warnings only clear the default tick.
 */
export type ImportFlag =
  | 'date' | 'futureDate' | 'amount' | 'precision' | 'currency' | 'title'
  | 'refund' | 'deposit' | 'fileDuplicate' | 'existingDuplicate' | 'truncated' | 'rejected'
  // Import P2: only rows made from a sentence have these.
  | 'amountUnverified' | 'dateAssumed' | 'refundOrIncome';
/** `rejected`: the server refused the row in a failed batch (fix round 4); any edit clears it. */
export const ERROR_FLAGS: readonly ImportFlag[] = ['date', 'futureDate', 'amount', 'precision', 'currency', 'title', 'rejected'];
export type ImportSource = 'HISTORY' | 'KEYWORD' | 'NONE' | 'USER' | 'AI';

export interface ImportCandidate {
  /** 1-based line in the data (after the header). */
  row: number;
  occurred_on: string;
  title: string;
  /** Positive minor units, or '' when the row has no usable amount. */
  amount_minor: string;
  category_id: string;
  tag_ids: string[];
  source: ImportSource;
  reason_key: 'HISTORY_EXACT' | 'HISTORY_PREFIX' | 'KEYWORD' | 'NONE' | 'USER' | 'PENDING' | 'AI';
  reason_params: Record<string, string>;
  flags: ImportFlag[];
  checked: boolean;
  /** What the file said, shown in the edit panel. */
  original: string;
  duplicate_of?: { occurred_on: string; title: string; amount_minor: string };
}

export const TITLE_LIMIT = 200;

export function displayTitle(raw: string) { return raw.replace(/\s+/g, ' ').trim(); }

/** Same day, same amount and the same title (spaces joined, case ignored) as an earlier row of the file. */
function fileKey(candidate: Pick<ImportCandidate, 'occurred_on' | 'amount_minor' | 'title'>) {
  return `${candidate.occurred_on}|${candidate.amount_minor}|${candidate.title.normalize('NFKC').toLocaleLowerCase('en-US')}`;
}

export function isError(flag: ImportFlag) { return ERROR_FLAGS.includes(flag); }
export function hasError(candidate: Pick<ImportCandidate, 'flags'>) { return candidate.flags.some(isError); }

export interface BuildOptions { today: string; currency: string; uncategorizedId: string }

export interface BuildResult {
  candidates: ImportCandidate[];
  stats: { roc: boolean; negative: boolean; yearGuessed: boolean; negativeMeansExpense: boolean };
}

export function buildCandidates(rows: string[][], mapping: ImportMapping, options: BuildOptions): BuildResult {
  const amounts = rows.map(row => mapping.amount >= 0 ? parseImportAmount(row[mapping.amount] ?? '', options.currency) : { kind: 'empty' as const });
  const parsed = amounts.filter(amount => amount.kind === 'amount');
  // Some banks write spending as negative numbers. When most amounts are negative, negative means spending
  // and positive rows are the refunds.
  const negativeMeansExpense = parsed.length > 0 && parsed.filter(amount => amount.negative).length * 2 > parsed.length;
  const stats = { roc: false, negative: false, yearGuessed: false, negativeMeansExpense };
  const seen = new Set<string>();
  const candidates = rows.map((row, index): ImportCandidate => {
    const flags: ImportFlag[] = [];
    const date = mapping.date >= 0 ? parseImportDate(row[mapping.date] ?? '', options.today) : null;
    if (date?.roc) stats.roc = true;
    if (date?.yearGuessed) stats.yearGuessed = true;
    if (!date) flags.push('date');
    else if (date.iso > options.today) flags.push('futureDate');
    const amount = amounts[index];
    let minor = '';
    if (amount.kind === 'amount' && amount.minor !== '0') {
      minor = amount.minor;
      if (amount.negative) stats.negative = true;
      if (amount.negative !== negativeMeansExpense) flags.push('refund');
    } else flags.push(amount.kind === 'precision' ? 'precision' : 'amount');
    if (mapping.income >= 0) {
      const income = parseImportAmount(row[mapping.income] ?? '', options.currency);
      if (income.kind === 'amount' && income.minor !== '0') flags.push('deposit');
    }
    if (mapping.currency >= 0) {
      const code = readCurrency(row[mapping.currency] ?? '');
      if (code && code !== options.currency) flags.push('currency');
    }
    const original = mapping.title >= 0 ? row[mapping.title] ?? '' : '';
    let title = displayTitle(original);
    if (!title) flags.push('title');
    else if (title.length > TITLE_LIMIT) { title = title.slice(0, TITLE_LIMIT); flags.push('truncated'); }
    const candidate: ImportCandidate = { row: index + 1, occurred_on: date?.iso ?? '', title, amount_minor: minor,
      category_id: options.uncategorizedId, tag_ids: [], source: 'NONE', reason_key: 'PENDING', reason_params: {},
      flags, checked: false, original };
    if (date && minor && title) {
      const key = fileKey(candidate);
      if (seen.has(key)) flags.push('fileDuplicate');
      seen.add(key);
    }
    candidate.checked = defaultChecked(candidate);
    return candidate;
  });
  return { candidates, stats };
}

/** Spec §5: only rows with no flag, or only the truncated-title or assumed-date note, start ticked. */
export function defaultChecked(candidate: Pick<ImportCandidate, 'flags'>) {
  return candidate.flags.every(flag => flag === 'truncated' || flag === 'dateAssumed');
}

export interface PreviewRow {
  row: number; category_id: string; tag_ids: string[]; source: 'HISTORY' | 'KEYWORD' | 'NONE';
  reason_key: 'HISTORY_EXACT' | 'HISTORY_PREFIX' | 'KEYWORD' | 'NONE'; reason_params: Record<string, string>;
  duplicate_of?: { expense_id: string; occurred_on: string; title: string; amount_minor: string };
}

/** Puts the server's classification on each candidate; a possible duplicate in the chest clears the tick. */
export function applyPreview(candidates: ImportCandidate[], preview: PreviewRow[]): ImportCandidate[] {
  const byRow = new Map(preview.map(row => [row.row, row]));
  return candidates.map(candidate => {
    const found = byRow.get(candidate.row);
    if (!found) return { ...candidate, reason_key: candidate.reason_key === 'PENDING' ? 'NONE' : candidate.reason_key };
    const flags = found.duplicate_of && !candidate.flags.includes('existingDuplicate') ? [...candidate.flags, 'existingDuplicate' as const] : candidate.flags;
    return { ...candidate, category_id: found.category_id, tag_ids: found.tag_ids, source: found.source, reason_key: found.reason_key,
      reason_params: found.reason_params, flags, checked: candidate.checked && !found.duplicate_of,
      ...(found.duplicate_of ? { duplicate_of: { occurred_on: found.duplicate_of.occurred_on, title: found.duplicate_of.title,
        amount_minor: found.duplicate_of.amount_minor } } : {}) };
  });
}

export interface CandidateEdit { title?: string; occurred_on?: string; amount_minor?: string | null; category_id?: string; tag_ids?: string[] }

/**
 * After an edit the errors are worked out again from the new values. Warnings stay (they describe the file),
 * except that a fixed title drops the truncation note, and a new date or amount answers "please check". A category the reader picked becomes "USER".
 */
export function editCandidate(candidate: ImportCandidate, edit: CandidateEdit, today: string): ImportCandidate {
  const next = { ...candidate };
  if (edit.title !== undefined) next.title = edit.title;
  if (edit.occurred_on !== undefined) next.occurred_on = edit.occurred_on;
  if (edit.amount_minor !== undefined) next.amount_minor = edit.amount_minor ?? '';
  if (edit.tag_ids !== undefined) next.tag_ids = edit.tag_ids;
  if (edit.category_id !== undefined && edit.category_id !== candidate.category_id) {
    next.category_id = edit.category_id; next.source = 'USER'; next.reason_key = 'USER'; next.reason_params = {};
  }
  let flags = candidate.flags.filter(flag => !isError(flag) || flag === 'currency');
  if (edit.title !== undefined) flags = flags.filter(flag => flag !== 'truncated');
  if (edit.occurred_on !== undefined) flags = flags.filter(flag => flag !== 'dateAssumed');
  if (edit.amount_minor !== undefined) flags = flags.filter(flag => flag !== 'amountUnverified');
  const title = displayTitle(next.title);
  if (!title || title.length > TITLE_LIMIT) flags.push('title');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(next.occurred_on)) flags.push('date');
  else if (next.occurred_on > today) flags.push('futureDate');
  if (!/^[1-9]\d{0,18}$/.test(next.amount_minor)) flags.push('amount');
  next.flags = [...new Set(flags)];
  if (hasError(next)) next.checked = false;
  return next;
}

export type ImportFilter = 'all' | 'attention' | 'uncategorized';

export function filterCandidates(candidates: ImportCandidate[], filter: ImportFilter, uncategorizedId: string) {
  if (filter === 'attention') return candidates.filter(candidate => candidate.flags.length > 0);
  if (filter === 'uncategorized') return candidates.filter(candidate => candidate.category_id === uncategorizedId);
  return candidates;
}

export function selectedTotal(candidates: ImportCandidate[]) {
  return candidates.filter(candidate => candidate.checked).reduce((sum, candidate) => sum + BigInt(candidate.amount_minor || '0'), BigInt(0)).toString();
}

/** The candidates a write sends, in the order of the body rows. */
export function sentCandidates(candidates: ImportCandidate[]) {
  return candidates.filter(candidate => candidate.checked && !hasError(candidate));
}

/**
 * Fix round 4: a whole-batch failure names the refused rows by their position in the sent array. Those candidates
 * get the `rejected` error (unticked, shown red). Returns the updated list and the refused data rows, in list order.
 */
export function markRejected(candidates: ImportCandidate[], sent: ImportCandidate[], indexes: number[]) {
  const refused = new Set(indexes.flatMap(index => sent[index] ? [sent[index].row] : []));
  const next = candidates.map(candidate => refused.has(candidate.row)
    ? { ...candidate, flags: [...new Set([...candidate.flags, 'rejected' as const])], checked: false } : candidate);
  return { candidates: next, rows: next.filter(candidate => refused.has(candidate.row)).map(candidate => candidate.row) };
}

/** The write body rows (spec §7.2). */
export function writeRows(candidates: ImportCandidate[]) {
  return sentCandidates(candidates).map(candidate => ({
    occurred_on: candidate.occurred_on, title: displayTitle(candidate.title), amount_minor: candidate.amount_minor,
    category_id: candidate.category_id, tag_ids: candidate.tag_ids,
  }));
}
