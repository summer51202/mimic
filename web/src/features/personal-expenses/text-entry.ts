import { isChosenCategory } from '../expense-form/more-values';
import { readStored, writeStored, type TextFlag, type TextRow } from '../personal-import/import-text';
import { minorToInput } from '@/shared/finance/minor-to-input';
import type { ExpenseFill } from './personal-expense-form';

/** Import P2.1 (docs/superpowers/specs/2026-12-22-phase-import-p2-1-entry-design.md): what a sentence becomes in the expense dialog. */
export type EntryMode = 'form' | 'text';
const MODE_KEY = 'mimic.expenseEntryMode';
const TEXT_SEEN_KEY = 'mimic.expenseTextSeen';
export const loadEntryMode = (): EntryMode => readStored(MODE_KEY) === 'text' ? 'text' : 'form';
export const saveEntryMode = (mode: EntryMode) => writeStored(MODE_KEY, mode);
/** The "new" badge goes away once this device has shown the sentence. */
export const loadTextSeen = () => readStored(TEXT_SEEN_KEY) === '1';
export const saveTextSeen = () => writeStored(TEXT_SEEN_KEY, '1');

export type FillNote = 'amountUnverified' | 'amountMissing' | 'dateAssumed' | 'dateInvalid' | 'dateFuture' | 'titleMissing' | 'currency';
const NOTES: Partial<Record<TextFlag, FillNote>> = {
  AMOUNT_UNVERIFIED: 'amountUnverified', AMOUNT_MISSING: 'amountMissing', AMOUNT_PRECISION: 'amountMissing',
  DATE_ASSUMED: 'dateAssumed', DATE_INVALID: 'dateInvalid', DATE_FUTURE: 'dateFuture', TITLE_MISSING: 'titleMissing', CURRENCY_MISMATCH: 'currency',
};

export type TextOutcome =
  | { kind: 'none' } | { kind: 'refund' } | { kind: 'many'; rows: TextRow[] }
  | { kind: 'one'; fill: ExpenseFill; notes: FillNote[]; duplicate: { today: boolean; date: string } | null };

/** One expense fills the form, several go to the review list, and a refund stays in the sentence (the form records spending only). */
export function textOutcome(rows: TextRow[], { today, currency }: { today: string; currency: string }): TextOutcome {
  if (rows.length > 1) return { kind: 'many', rows };
  const row = rows[0];
  if (!row) return { kind: 'none' };
  if (row.flags.includes('REFUND_OR_INCOME')) return { kind: 'refund' };
  const notes = row.flags.flatMap(flag => NOTES[flag] ?? []);
  // An amount in another currency is not this chest's amount: it is left for the reader to fill in.
  const amount = row.flags.includes('CURRENCY_MISMATCH') ? null : row.amount_minor;
  return {
    kind: 'one',
    fill: { title: row.title, amount: amount ? minorToInput(amount, currency) : '', occurred_on: row.occurred_on ?? today,
      category_id: isChosenCategory(row.category_id) ? row.category_id : '', tag_ids: row.tag_ids },
    // An empty amount has nothing to compare with the sentence.
    notes: amount ? notes : notes.filter(note => note !== 'amountUnverified'),
    duplicate: row.duplicate_of ? { today: row.duplicate_of.occurred_on === today, date: row.duplicate_of.occurred_on } : null,
  };
}
