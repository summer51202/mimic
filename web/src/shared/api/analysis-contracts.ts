import { z } from 'zod';
import { currencySchema } from './domain-contracts';

const uuid = z.string().uuid();
const signed = z.string().regex(/^(0|-?[1-9]\d*)$/);
const systemKey = z.string().nullable();
const count = z.number().int().nonnegative().safe();
/** Only with `currency=CONVERTED`: what the numbers rest on, and what is not in them. */
const conversion = z.object({
  approximate: z.literal(true), main_currency: currencySchema, source: z.literal('FAWAZ'), converted_count: count, pending_dates: count,
  unconverted: z.object({ count, by_currency: z.array(z.object({ currency: currencySchema, amount: signed }).strict()) }).strict(),
  oldest_rate_date: z.iso.date().nullable(), newest_rate_date: z.iso.date().nullable(),
}).strict().optional();
export const analysisPeriodSchema = z.enum(['week', 'month', 'year']);
export const analysisScopeSchema = z.enum(['all', 'personal', 'shared']);
/** The answer to `detail=2`. */
export const analysisSchema = z.object({
  period: analysisPeriodSchema, scope: analysisScopeSchema, currency: currencySchema, currencies: z.array(currencySchema),
  range: z.object({ start: z.iso.date(), end: z.iso.date(), days_elapsed: z.number().int().positive(), current: z.boolean(), today: z.iso.date() }).strict(),
  previous_range: z.object({ start: z.iso.date(), end: z.iso.date() }).strict(),
  currency_counts: z.array(z.object({ currency: currencySchema, count }).strict()),
  summary: z.object({ total: signed, personal: signed, shared: signed, previous_total: signed, count }).strict(),
  categories: z.array(z.object({ category_id: uuid, name: z.string().min(1), personal_minor: signed, shared_minor: signed, previous_minor: signed, system_key: systemKey }).strict()),
  trend: z.array(z.object({ start: z.iso.date(), amount_minor: signed, unconverted_count: count.optional(),
    categories: z.array(z.object({ category_id: uuid, system_key: systemKey, amount_minor: signed }).strict()) }).strict()).length(6),
  // Every day of a week or a month, the days to come too; empty for a year.
  days: z.array(z.object({ date: z.iso.date(), amount_minor: signed, count }).strict()).max(31),
  places: z.array(z.object({ name: z.string().min(1), count, amount_minor: signed, has_shared: z.boolean() }).strict()).max(5),
  pools: z.array(z.object({ space_id: uuid, name: z.string().min(1), amount_minor: signed }).strict()),
  deduped_count: count, conversion,
}).strict();
export const analysisEntriesSchema = z.object({
  category: z.object({ id: uuid, name: z.string().min(1) }).strict(), currency: currencySchema, truncated: z.boolean(), conversion,
  entries: z.array(z.object({
    kind: z.enum(['PERSONAL', 'SHARED']), space_id: uuid, expense_id: uuid, correction_id: uuid.nullable(), occurred_on: z.iso.date(),
    title: z.string().min(1), amount_minor: signed, total_minor: signed.nullable(),
    // Converted lists only: the entry's own currency, and the amount in the main one where there is a rate.
    currency: currencySchema.optional(), converted_minor: signed.nullable().optional(),
  }).strict()),
}).strict();
export type AnalysisPeriod = z.infer<typeof analysisPeriodSchema>;
export type AnalysisScope = z.infer<typeof analysisScopeSchema>;
export type Analysis = z.infer<typeof analysisSchema>;
export type AnalysisEntries = z.infer<typeof analysisEntriesSchema>;
