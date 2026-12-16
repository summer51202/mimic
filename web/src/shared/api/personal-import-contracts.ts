import { z } from 'zod';

// Import P1 (docs/superpowers/specs/2026-12-15-phase-import-p1-design.md §7).
const uuid = z.string().uuid();
const positive = z.string().regex(/^[1-9]\d{0,18}$/);
const minor = z.string().regex(/^(0|[1-9]\d*)$/);
export const importPreviewSchema = z.object({ rows: z.array(z.object({
  row: z.number().int().nonnegative(), category_id: uuid, tag_ids: z.array(uuid).max(20),
  source: z.enum(['HISTORY', 'KEYWORD', 'NONE']), reason_key: z.enum(['HISTORY_EXACT', 'HISTORY_PREFIX', 'KEYWORD', 'NONE']),
  reason_params: z.record(z.string(), z.string()),
  duplicate_of: z.object({ expense_id: uuid, occurred_on: z.iso.date(), title: z.string(), amount_minor: positive }).optional(),
})) });
export const importBatchSchema = z.object({
  id: uuid, created_at: z.iso.datetime({ offset: true }), row_count: z.number().int().positive(), total_minor: minor,
  source: z.object({ kind: z.literal('CSV'), name: z.string().min(1).max(200) }), undone_at: z.iso.datetime({ offset: true }).nullable(),
  active_count: z.number().int().nonnegative(), undo_until: z.iso.datetime({ offset: true }),
});
export const importCreateSchema = z.object({ batch: importBatchSchema, expense_ids: z.array(uuid) });
export const importListSchema = z.object({ batches: z.array(importBatchSchema) });
export const importUndoSchema = z.object({ batch: importBatchSchema, deleted_count: z.number().int().nonnegative() });
export type ImportBatch = z.infer<typeof importBatchSchema>;
