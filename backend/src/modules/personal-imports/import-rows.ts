import { parseExpenseDate, parseExpenseMinor } from '../expense-records/expense-values';

/**
 * Import P1 write rows (spec §7.2). Each row is checked on its own so a failed batch can name every failed row
 * with the same EXPENSE_* codes the single-record API uses. Taxonomy is checked later, against the database.
 */
export interface ImportRowValue {
  occurredOn: Date; occurredOnText: string; amountMinor: bigint; title: string;
  categoryId: string | undefined; tagIds: string[]; note: string | null;
}
export type ImportRowCheck = { ok: true; value: ImportRowValue } | { ok: false; code: string };

const allowed = new Set(['occurred_on', 'title', 'amount_minor', 'category_id', 'tag_ids', 'note']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function checkImportRow(raw: unknown, today: Date): ImportRowCheck {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, code: 'EXPENSE_INPUT_INVALID' };
  const row = raw as Record<string, unknown>;
  if (Object.keys(row).some(key => !allowed.has(key))) return { ok: false, code: 'EXPENSE_INPUT_INVALID' };
  let amountMinor: bigint;
  try { amountMinor = parseExpenseMinor(row.amount_minor as string); } catch { return { ok: false, code: 'EXPENSE_AMOUNT_INVALID' }; }
  let occurredOn: Date;
  try { occurredOn = parseExpenseDate(row.occurred_on as string); } catch { return { ok: false, code: 'EXPENSE_DATE_INVALID' }; }
  if (occurredOn > today) return { ok: false, code: 'EXPENSE_DATE_INVALID' };
  const title = typeof row.title === 'string' ? row.title.trim() : '';
  if (title.length < 1 || title.length > 200) return { ok: false, code: 'EXPENSE_TITLE_INVALID' };
  if (row.category_id !== undefined && (typeof row.category_id !== 'string' || !uuid.test(row.category_id))) {
    return { ok: false, code: 'TAXONOMY_SELECTION_INVALID' };
  }
  const tags = row.tag_ids ?? [];
  if (!Array.isArray(tags) || tags.length > 20 || tags.some(id => typeof id !== 'string' || !uuid.test(id)) || new Set(tags).size !== tags.length) {
    return { ok: false, code: 'TAXONOMY_SELECTION_INVALID' };
  }
  const note = row.note ?? null;
  if (note !== null && (typeof note !== 'string' || note.length > 2000)) return { ok: false, code: 'EXPENSE_NOTE_INVALID' };
  return { ok: true, value: { occurredOn, occurredOnText: row.occurred_on as string, amountMinor, title,
    categoryId: row.category_id as string | undefined, tagIds: tags as string[], note: note as string | null } };
}

/** Per-user fixed window limiter for the preview (spec §7.1: about 20 calls a minute). In memory, per API instance. */
export class ImportRateLimiter {
  private readonly hits = new Map<string, number[]>();
  constructor(private readonly limit = 20, private readonly windowMs = 60_000) {}
  take(userId: string, now = Date.now()): boolean {
    const recent = (this.hits.get(userId) ?? []).filter(at => at > now - this.windowMs);
    if (recent.length >= this.limit) { this.hits.set(userId, recent); return false; }
    recent.push(now);
    this.hits.set(userId, recent);
    if (this.hits.size > 10_000) for (const [key, list] of this.hits) if (!list.some(at => at > now - this.windowMs)) this.hits.delete(key);
    return true;
  }
}
