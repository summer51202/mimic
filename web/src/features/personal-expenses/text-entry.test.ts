import { beforeEach, describe, expect, it } from 'vitest';
import type { TextRow } from '../personal-import/import-text';
import { UNCATEGORIZED_CATEGORY_ID } from '../expense-form/more-values';
import { loadEntryMode, loadTextSeen, saveEntryMode, saveTextSeen, textOutcome } from './text-entry';

const food = '20000000-0000-4000-8000-000000000001';
const row = (over: Partial<TextRow> = {}): TextRow => ({ row: 1, occurred_on: '2026-12-22', title: '午餐', amount_minor: '28000', category_id: food, tag_ids: [],
  source: 'AI', reason_key: 'AI', reason_params: {}, flags: [], ...over });
const options = { today: '2026-12-22', currency: 'TWD' };

describe('textOutcome', () => {
  it('fills the form from one row and keeps no uncategorized id', () => {
    expect(textOutcome([row()], options)).toEqual({ kind: 'one', notes: [], duplicate: null,
      fill: { title: '午餐', amount: '280', occurred_on: '2026-12-22', category_id: food, tag_ids: [] } });
    expect(textOutcome([row({ category_id: UNCATEGORIZED_CATEGORY_ID })], options)).toMatchObject({ fill: { category_id: '' } });
    expect(textOutcome([row({ amount_minor: '980' })], { ...options, currency: 'JPY' })).toMatchObject({ fill: { amount: '980' } });
  });

  it.each([
    ['AMOUNT_UNVERIFIED', {}, { amount: '280', occurred_on: '2026-12-22' }, 'amountUnverified'],
    ['AMOUNT_MISSING', { amount_minor: null }, { amount: '' }, 'amountMissing'],
    ['AMOUNT_PRECISION', { amount_minor: null }, { amount: '' }, 'amountMissing'],
    ['DATE_ASSUMED', {}, { occurred_on: '2026-12-22' }, 'dateAssumed'],
    ['DATE_INVALID', { occurred_on: null }, { occurred_on: '2026-12-22' }, 'dateInvalid'],
    ['DATE_FUTURE', { occurred_on: '2026-12-30' }, { occurred_on: '2026-12-30' }, 'dateFuture'],
    ['TITLE_MISSING', { title: '' }, { title: '' }, 'titleMissing'],
    ['CURRENCY_MISMATCH', {}, { amount: '', title: '午餐' }, 'currency'],
  ] as const)('explains %s', (flag, over, fill, note) => {
    expect(textOutcome([row({ ...over, flags: [flag] })], options)).toMatchObject({ kind: 'one', fill, notes: [note] });
  });

  it('says whether the similar expense is from today', () => {
    const duplicate_of = { occurred_on: '2026-12-22', title: '午餐', amount_minor: '28000' };
    expect(textOutcome([row({ duplicate_of })], options)).toMatchObject({ duplicate: { today: true } });
    expect(textOutcome([row({ duplicate_of: { ...duplicate_of, occurred_on: '2026-12-21' } })], options)).toMatchObject({ duplicate: { today: false, date: '2026-12-21' } });
  });

  it('never fills a refund, and sends several rows to the review list', () => {
    expect(textOutcome([row({ flags: ['REFUND_OR_INCOME'] })], options)).toEqual({ kind: 'refund' });
    expect(textOutcome([], options)).toEqual({ kind: 'none' });
    expect(textOutcome([row(), row({ row: 2, flags: ['REFUND_OR_INCOME'] })], options)).toMatchObject({ kind: 'many' });
  });
});

describe('device memory', () => {
  beforeEach(() => window.localStorage.clear());
  it('starts on the form and remembers the last way and that the sentence was seen', () => {
    expect([loadEntryMode(), loadTextSeen()]).toEqual(['form', false]);
    saveEntryMode('text'); saveTextSeen();
    expect([loadEntryMode(), loadTextSeen()]).toEqual(['text', true]);
  });
});
