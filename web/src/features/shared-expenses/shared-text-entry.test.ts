import { describe, expect, it } from 'vitest';
import { sharedTextSchema, type SharedTextAnswer } from '@/shared/api/shared-text-contracts';
import type { SharedParticipant } from '@/shared/api/shared-finance-contracts';
import { sharedTextOutcome } from './shared-text-entry';

const me = '10000000-0000-4000-8000-000000000001';
const ming = '10000000-0000-4000-8000-000000000002';
const food = '20000000-0000-4000-8000-000000000001';
const person = (id: string, name: string, from = '2026-01-01', to: string | null = null): SharedParticipant =>
  ({ id, user_id: id, display_name: name, role: 'PARTICIPANT', effective_from: from, effective_to: to, avatar_class: null });
const entry = { title: '晚餐', occurred_on: '2026-12-24', amount_minor: '90000', amount_parts_minor: ['90000'], category_id: food, category_source: 'AI' as const, flags: [] };
const answer = (over: Partial<NonNullable<SharedTextAnswer['entry']>> = {}, payer: SharedTextAnswer['payer'] = { status: 'DEFAULT_ME', user_id: me, text: null }): SharedTextAnswer =>
  ({ usage: { used: 1, limit: 20 }, entry_count: 1, entry: { ...entry, ...over }, payer });
const outcome = (value: SharedTextAnswer, participants = [person(me, '阿明'), person(ming, '王小明')]) =>
  sharedTextOutcome(value, { today: '2026-12-25', currency: 'TWD', currentUserId: me, participants });

describe('a sentence in the shared dialog', () => {
  it('fills title, amount, date, category and one payer', () => {
    expect(outcome(answer())).toEqual({ kind: 'one', notes: [], payer: null,
      fill: { title: '晚餐', amount: '900', occurred_on: '2026-12-24', category_id: food, payer_id: me } });
    expect(outcome(answer({ occurred_on: null, amount_minor: null, category_id: null, flags: ['DATE_INVALID', 'AMOUNT_MISSING', 'AMOUNT_UNVERIFIED'] }))).toMatchObject({
      notes: ['dateInvalid', 'amountMissing'], fill: { amount: '', occurred_on: '2026-12-25', category_id: '' } });
  });
  it('says who pays and why', () => {
    expect(outcome(answer({}, { status: 'MATCHED', user_id: ming, text: '小明' }))).toMatchObject({ payer: { kind: 'matched', name: '王小明' }, fill: { payer_id: ming } });
    expect(outcome(answer({}, { status: 'NOT_FOUND', user_id: me, text: '小華' }))).toMatchObject({ payer: { kind: 'notFound', text: '小華' }, fill: { payer_id: me } });
    expect(outcome(answer({}, { status: 'AMBIGUOUS', user_id: me, text: '小明' }))).toMatchObject({ payer: { kind: 'ambiguous', text: '小明' }, fill: { payer_id: me } });
  });
  it('does not choose a payer the form cannot show', () => {
    const matched = answer({}, { status: 'MATCHED', user_id: ming, text: '小明' });
    for (const people of [[person(me, '阿明')], [person(me, '阿明'), person(ming, '王小明', '2026-12-25')], [person(me, '阿明'), person(ming, '王小明', '2026-01-01', '2026-12-25')]]) {
      expect(outcome(matched, people)).toMatchObject({ payer: { kind: 'notFound', text: '小明' }, fill: { payer_id: me } });
    }
  });
  it('fills nothing for none, several or a refund', () => {
    expect(outcome({ ...answer(), entry_count: 0, entry: null, payer: null })).toEqual({ kind: 'none' });
    expect(outcome({ ...answer(), entry_count: 3, entry: null, payer: null })).toEqual({ kind: 'many', count: 3 });
    expect(outcome(answer({ amount_minor: null, flags: ['REFUND_OR_INCOME'] }))).toEqual({ kind: 'refund' });
  });
  it('rejects an answer whose count and entry disagree', () => {
    expect(sharedTextSchema.safeParse(answer()).success).toBe(true);
    expect(sharedTextSchema.safeParse({ ...answer(), entry: null }).success).toBe(false);
    expect(sharedTextSchema.safeParse({ ...answer(), entry_count: 2 }).success).toBe(false);
  });
  it('leaves the amount empty and says so when it is in another currency', () => {
    expect(outcome(answer({ amount_minor: '5000', amount_parts_minor: ['5000'], flags: ['CURRENCY_MISMATCH', 'AMOUNT_UNVERIFIED'] }))).toMatchObject({
      kind: 'one', notes: ['currency'], fill: { title: '晚餐', amount: '', payer_id: me } });
  });
});
