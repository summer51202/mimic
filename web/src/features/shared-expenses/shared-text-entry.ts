import type { SharedParticipant } from '@/shared/api/shared-finance-contracts';
import type { SharedTextAnswer } from '@/shared/api/shared-text-contracts';
import { isChosenCategory } from '../expense-form/more-values';
import { fillNotes, type FillNote } from '../personal-expenses/text-entry';
import { minorToInput } from '@/shared/finance/minor-to-input';

export interface SharedExpenseFill { title: string; amount: string; occurred_on: string; category_id: string; payer_id: string }
export type PayerNote = { kind: 'matched'; name: string } | { kind: 'notFound' | 'ambiguous'; text: string };
export type SharedTextOutcome = { kind: 'none' } | { kind: 'refund' } | { kind: 'many'; count: number }
  | { kind: 'one'; fill: SharedExpenseFill; notes: FillNote[]; payer: PayerNote | null };

/** What a sentence becomes in the shared expense dialog (spec §4). A chest records one expense at a time, and spending only. */
export function sharedTextOutcome({ entry_count: count, entry, payer }: SharedTextAnswer,
  { today, currency, currentUserId, participants }: { today: string; currency: string; currentUserId: string; participants: SharedParticipant[] }): SharedTextOutcome {
  if (count > 1) return { kind: 'many', count };
  if (!entry || !payer) return { kind: 'none' };
  if (entry.flags.includes('REFUND_OR_INCOME')) return { kind: 'refund' };
  const date = entry.occurred_on ?? today;
  // Someone who joined after this page was loaded has no box to tick yet.
  const person = participants.find(item => item.user_id === payer.user_id && item.effective_to === null && item.effective_from <= date);
  const text = payer.text ?? '';
  // An amount in another currency is not this chest's amount: it is left for the reader to fill in.
  const amount = entry.flags.includes('CURRENCY_MISMATCH') ? null : entry.amount_minor;
  const note: PayerNote | null = payer.status === 'DEFAULT_ME' ? null : payer.status === 'AMBIGUOUS' ? { kind: 'ambiguous', text }
    : payer.status === 'MATCHED' && person ? { kind: 'matched', name: person.display_name } : { kind: 'notFound', text };
  return { kind: 'one', payer: note, notes: fillNotes(entry.flags, amount !== null),
    fill: { title: entry.title, amount: amount ? minorToInput(amount, currency) : '', occurred_on: date,
      category_id: isChosenCategory(entry.category_id) ? entry.category_id! : '', payer_id: person?.user_id ?? currentUserId } };
}
