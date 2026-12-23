import { z } from 'zod';
import type { ImportCandidate, ImportFilter } from './import-candidates';
import type { ImportEncoding } from './csv-read';

/**
 * Import P1 browser storage (spec §4, §9). Templates: `mimic.importTemplates`, keyed by the header hash.
 * The review list: `mimic.importDraft.<spaceId>`, so a reload keeps it until it is imported or dropped.
 * Storage failures are ignored: the page still works, it only forgets.
 */
const TEMPLATES_KEY = 'mimic.importTemplates';
export const draftKey = (spaceId: string) => `mimic.importDraft.${spaceId}`;

const mappingSchema = z.object({ date: z.number().int(), amount: z.number().int(), title: z.number().int(), income: z.number().int(), currency: z.number().int() });
const templateSchema = z.object({ name: z.string().max(80), mapping: mappingSchema, headerIndex: z.number().int().nonnegative(),
  encoding: z.enum(['UTF-8', 'Big5', 'Shift_JIS']) });
export type ImportTemplate = z.infer<typeof templateSchema>;

function storage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}

export function loadTemplate(key: string): ImportTemplate | null {
  try {
    const all = JSON.parse(storage()?.getItem(TEMPLATES_KEY) ?? '{}') as Record<string, unknown>;
    const parsed = templateSchema.safeParse(all[key]);
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

export function saveTemplate(key: string, template: ImportTemplate) {
  try {
    const store = storage();
    if (!store) return;
    const all = JSON.parse(store.getItem(TEMPLATES_KEY) ?? '{}') as Record<string, unknown>;
    all[key] = template;
    store.setItem(TEMPLATES_KEY, JSON.stringify(all));
  } catch { /* storage full or blocked */ }
}

const flagSchema = z.enum(['date', 'futureDate', 'amount', 'precision', 'currency', 'title', 'refund', 'deposit', 'fileDuplicate', 'existingDuplicate', 'truncated', 'rejected',
  'amountUnverified', 'dateAssumed', 'refundOrIncome']);
const candidateSchema = z.object({
  row: z.number().int(), occurred_on: z.string(), title: z.string(), amount_minor: z.string(), category_id: z.string(),
  tag_ids: z.array(z.string()), source: z.enum(['HISTORY', 'KEYWORD', 'NONE', 'USER', 'AI']),
  reason_key: z.enum(['HISTORY_EXACT', 'HISTORY_PREFIX', 'KEYWORD', 'NONE', 'USER', 'PENDING', 'AI']), reason_params: z.record(z.string(), z.string()),
  flags: z.array(flagSchema), checked: z.boolean(), original: z.string(),
  duplicate_of: z.object({ occurred_on: z.string(), title: z.string(), amount_minor: z.string() }).optional(),
});
const draftSchema = z.object({
  version: z.literal(1), kind: z.enum(['CSV', 'TEXT']).default('CSV'), fileName: z.string(), encoding: z.string(), candidates: z.array(candidateSchema),
  filter: z.enum(['all', 'attention', 'uncategorized']), previewFailed: z.boolean(),
  attempt: z.object({ fingerprint: z.string(), requestId: z.string().uuid() }).nullable(),
  fresh: z.boolean().optional(),
});
export interface ImportDraft {
  version: 1;
  /** Drafts saved before import P2 have no kind and read as CSV. */
  kind: 'CSV' | 'TEXT';
  fileName: string; encoding: ImportEncoding | string; candidates: ImportCandidate[]; filter: ImportFilter;
  previewFailed: boolean;
  /** The request id of the last import attempt and the rows it sent, so a retry of the same rows reuses it. */
  attempt: { fingerprint: string; requestId: string } | null;
  /** Import P2.1: just made in the expense dialog; the import page drops the mark when it opens the list. */
  fresh?: boolean;
}

export function loadDraft(spaceId: string): ImportDraft | null {
  try {
    const parsed = draftSchema.safeParse(JSON.parse(storage()?.getItem(draftKey(spaceId)) ?? 'null'));
    return parsed.success && parsed.data.candidates.length ? parsed.data as ImportDraft : null;
  } catch { return null; }
}

export function saveDraft(spaceId: string, draft: ImportDraft) {
  try { storage()?.setItem(draftKey(spaceId), JSON.stringify(draft)); } catch { /* storage full or blocked */ }
}

export function clearDraft(spaceId: string) {
  try { storage()?.removeItem(draftKey(spaceId)); } catch { /* blocked */ }
}
