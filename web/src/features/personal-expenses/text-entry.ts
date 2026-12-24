import { isChosenCategory } from '../expense-form/more-values';
import { readStored, writeStored, type TextFlag, type TextRow } from '../personal-import/import-text';
import { minorToInput } from '@/shared/finance/minor-to-input';
import type { ExpenseFill } from './personal-expense-form';

/** Import P2.1 (docs/superpowers/specs/2026-12-22-phase-import-p2-1-entry-design.md): what a sentence becomes in the expense dialog. */
export type EntryMode = 'form' | 'text';
/** The personal and the shared dialog remember the choice and the badge separately. */
export type EntryScope = 'personal' | 'shared';
const MODE_KEY = { personal: 'mimic.expenseEntryMode', shared: 'mimic.sharedExpenseEntryMode' };
const TEXT_SEEN_KEY = { personal: 'mimic.expenseTextSeen', shared: 'mimic.sharedExpenseTextSeen' };
export const loadEntryMode = (scope: EntryScope = 'personal'): EntryMode => readStored(MODE_KEY[scope]) === 'text' ? 'text' : 'form';
export const saveEntryMode = (mode: EntryMode, scope: EntryScope = 'personal') => writeStored(MODE_KEY[scope], mode);
/** The "new" badge goes away once this device has shown the sentence. */
export const loadTextSeen = (scope: EntryScope = 'personal') => readStored(TEXT_SEEN_KEY[scope]) === '1';
export const saveTextSeen = (scope: EntryScope = 'personal') => writeStored(TEXT_SEEN_KEY[scope], '1');

export type FillNote = 'amountUnverified' | 'amountMissing' | 'dateAssumed' | 'dateInvalid' | 'dateFuture' | 'titleMissing' | 'currency';
const NOTES: Partial<Record<TextFlag, FillNote>> = {
  AMOUNT_UNVERIFIED: 'amountUnverified', AMOUNT_MISSING: 'amountMissing', AMOUNT_PRECISION: 'amountMissing',
  DATE_ASSUMED: 'dateAssumed', DATE_INVALID: 'dateInvalid', DATE_FUTURE: 'dateFuture', TITLE_MISSING: 'titleMissing', CURRENCY_MISMATCH: 'currency',
};
/** What to check above the filled form. An empty amount has nothing to compare with the sentence. */
export function fillNotes(flags: TextFlag[], hasAmount: boolean): FillNote[] {
  const notes = flags.flatMap(flag => NOTES[flag] ?? []);
  return hasAmount ? notes : notes.filter(note => note !== 'amountUnverified');
}

export type TextOutcome =
  | { kind: 'none' } | { kind: 'refund' } | { kind: 'many'; rows: TextRow[] }
  | { kind: 'one'; fill: ExpenseFill; notes: FillNote[]; duplicate: { today: boolean; date: string } | null };

/** One expense fills the form, several go to the review list, and a refund stays in the sentence (the form records spending only). */
export function textOutcome(rows: TextRow[], { today, currency }: { today: string; currency: string }): TextOutcome {
  if (rows.length > 1) return { kind: 'many', rows };
  const row = rows[0];
  if (!row) return { kind: 'none' };
  if (row.flags.includes('REFUND_OR_INCOME')) return { kind: 'refund' };
  // An amount in another currency is not this chest's amount: it is left for the reader to fill in.
  const amount = row.flags.includes('CURRENCY_MISMATCH') ? null : row.amount_minor;
  return {
    kind: 'one',
    fill: { title: row.title, amount: amount ? minorToInput(amount, currency) : '', occurred_on: row.occurred_on ?? today,
      category_id: isChosenCategory(row.category_id) ? row.category_id : '', tag_ids: row.tag_ids },
    notes: fillNotes(row.flags, amount !== null),
    duplicate: row.duplicate_of ? { today: row.duplicate_of.occurred_on === today, date: row.duplicate_of.occurred_on } : null,
  };
}
