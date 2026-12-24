import { z } from 'zod';
import { aiUsageSchema, importTextSchema } from './personal-import-contracts';

// docs/superpowers/specs/2026-12-25-phase-shared-text-entry-design.md §2.
const uuid = z.string().uuid();
const positive = z.string().regex(/^[1-9]\d{0,18}$/);
export const sharedTextSchema = z.object({
  usage: aiUsageSchema, entry_count: z.number().int().nonnegative(),
  entry: z.object({
    title: z.string(), occurred_on: z.iso.date().nullable(), amount_minor: positive.nullable(), amount_parts_minor: z.array(positive),
    category_id: uuid.nullable(), category_source: z.enum(['KEYWORD', 'AI', 'NONE']),
    // The same flags as a personal sentence, so a new one needs one change.
    flags: importTextSchema.shape.rows.element.shape.flags,
  }).nullable(),
  payer: z.object({ status: z.enum(['DEFAULT_ME', 'MATCHED', 'NOT_FOUND', 'AMBIGUOUS']), user_id: uuid, text: z.string().nullable() }).nullable(),
}).refine(answer => (answer.entry_count === 1) === (answer.entry !== null && answer.payer !== null));
export type SharedTextAnswer = z.infer<typeof sharedTextSchema>;
