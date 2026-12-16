import { checkImportRow, ImportRateLimiter } from './import-rows';

const today = new Date('2026-12-16T00:00:00.000Z');
const row = { occurred_on: '2026-12-01', title: ' Lunch ', amount_minor: '12000' };
const id = '20000000-0000-4000-8000-000000000001';

describe('import row checks', () => {
  it('accepts a valid row and trims the title', () => {
    const checked = checkImportRow({ ...row, category_id: id, tag_ids: [id], note: null }, today);
    expect(checked).toMatchObject({ ok: true, value: { title: 'Lunch', amountMinor: 12000n, categoryId: id, tagIds: [id], note: null } });
  });

  it.each([
    [{ ...row, amount_minor: '0' }, 'EXPENSE_AMOUNT_INVALID'],
    [{ ...row, amount_minor: '-5' }, 'EXPENSE_AMOUNT_INVALID'],
    [{ ...row, amount_minor: 12 }, 'EXPENSE_AMOUNT_INVALID'],
    [{ ...row, amount_minor: '1.5' }, 'EXPENSE_AMOUNT_INVALID'],
    [{ ...row, occurred_on: '2026-12-17' }, 'EXPENSE_DATE_INVALID'],
    [{ ...row, occurred_on: '2026-02-30' }, 'EXPENSE_DATE_INVALID'],
    [{ ...row, occurred_on: undefined }, 'EXPENSE_DATE_INVALID'],
    [{ ...row, title: '   ' }, 'EXPENSE_TITLE_INVALID'],
    [{ ...row, title: 'x'.repeat(201) }, 'EXPENSE_TITLE_INVALID'],
    [{ ...row, note: 'x'.repeat(2001) }, 'EXPENSE_NOTE_INVALID'],
    [{ ...row, category_id: 'nope' }, 'TAXONOMY_SELECTION_INVALID'],
    [{ ...row, tag_ids: [id, id] }, 'TAXONOMY_SELECTION_INVALID'],
    [{ ...row, tag_ids: Array.from({ length: 21 }, (_, i) => `20000000-0000-4000-8000-0000000010${String(i).padStart(2, '0')}`) }, 'TAXONOMY_SELECTION_INVALID'],
    [{ ...row, extra: 1 }, 'EXPENSE_INPUT_INVALID'],
    ['row', 'EXPENSE_INPUT_INVALID'],
  ])('rejects %j with %s', (raw, code) => {
    expect(checkImportRow(raw, today)).toEqual({ ok: false, code });
  });

  it('accepts today in the space time zone', () => {
    expect(checkImportRow({ ...row, occurred_on: '2026-12-16' }, today).ok).toBe(true);
  });
});

describe('import preview rate limit', () => {
  it('allows 20 calls a minute per user', () => {
    const limiter = new ImportRateLimiter(20, 60_000);
    for (let i = 0; i < 20; i++) expect(limiter.take('a', 1000 + i)).toBe(true);
    expect(limiter.take('a', 2000)).toBe(false);
    expect(limiter.take('b', 2000)).toBe(true);
    expect(limiter.take('a', 61_001)).toBe(true);
  });
});
