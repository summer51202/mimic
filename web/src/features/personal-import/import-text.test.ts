import { describe, expect, it } from 'vitest';
import { editCandidate, hasError } from './import-candidates';
import { aiErrorKey, applySuggestions, suggestTargets, textCandidates, textName, type TextRow } from './import-text';

const UNC = '20000000-0000-4000-8000-000000000016';
const FOOD = '20000000-0000-4000-8000-000000000001';
const row = (over: Partial<TextRow> = {}): TextRow => ({ row: 1, occurred_on: '2026-12-22', title: '木盒', amount_minor: '30000', category_id: UNC,
  tag_ids: [], source: 'NONE', reason_key: 'NONE', reason_params: {}, flags: [], ...over });
const one = (over: Partial<TextRow> = {}) => textCandidates([row(over)], '木盒 300')[0];

describe('text rows as candidates', () => {
  it('ticks clean rows and assumed dates; unverified amounts, refunds and duplicates start unticked', () => {
    expect(one()).toMatchObject({ checked: true, original: '木盒 300' });
    expect(one({ flags: ['DATE_ASSUMED'] })).toMatchObject({ checked: true, flags: ['dateAssumed'] });
    expect(one({ flags: ['AMOUNT_UNVERIFIED'] })).toMatchObject({ checked: false, flags: ['amountUnverified'] });
    expect(hasError(one({ flags: ['AMOUNT_UNVERIFIED'] }))).toBe(false);
    expect(one({ flags: ['REFUND_OR_INCOME'] }).checked).toBe(false);
    expect(one({ flags: ['CURRENCY_MISMATCH'] })).toMatchObject({ checked: false, flags: ['currency'] });
    expect(one({ duplicate_of: { occurred_on: '2026-12-22', title: '木盒', amount_minor: '30000' } })).toMatchObject({ checked: false, flags: ['existingDuplicate'] });
  });
  it('blocks rows without a usable amount or date', () => {
    for (const flags of [['AMOUNT_MISSING'], ['AMOUNT_PRECISION'], ['DATE_INVALID'], ['DATE_FUTURE'], ['TITLE_MISSING']] as TextRow['flags'][]) expect(hasError(one({ flags }))).toBe(true);
    expect(one({ amount_minor: null, occurred_on: null, flags: ['AMOUNT_MISSING', 'DATE_INVALID'] })).toMatchObject({ amount_minor: '', occurred_on: '' });
  });
  it('clears "please check" once the reader edits that field', () => {
    const candidate = one({ flags: ['AMOUNT_UNVERIFIED', 'DATE_ASSUMED'] });
    expect(editCandidate(candidate, { amount_minor: '31000' }, '2026-12-22').flags).toEqual(['dateAssumed']);
    expect(editCandidate(candidate, { occurred_on: '2026-12-21' }, '2026-12-22').flags).toEqual(['amountUnverified']);
  });
  it('names the batch after the first 30 characters', () => {
    expect(textName(` 今天\n${'字'.repeat(40)}`)).toBe(`今天 ${'字'.repeat(27)}`);
  });
});

describe('AI categories', () => {
  const list = [one(), { ...one({ title: '竹籃' }), row: 2 }, { ...one({ title: '木盒' }), row: 3 },
    { ...one({ title: '便當', category_id: FOOD, source: 'KEYWORD' }), row: 4 }, { ...one({ title: '自己選的' }), row: 5, source: 'USER' as const }];
  it('asks about each uncategorized, untouched name once, 50 names at a time', () => {
    expect(suggestTargets(list, UNC, new Set())).toEqual({ titles: ['木盒', '竹籃'], rows: 3 });
    expect(suggestTargets(list, UNC, new Set(['木盒']))).toEqual({ titles: ['竹籃'], rows: 1 });
    const many = Array.from({ length: 60 }, (_, i) => ({ ...one({ title: `t${i}` }), row: i }));
    expect(suggestTargets([...many, { ...one({ title: 't0' }), row: 60 }], UNC, new Set())).toMatchObject({ rows: 51 });
  });
  it('fills only rows still uncategorized, not set by the reader, with the same name', () => {
    const edited = list.map(item => item.row === 2 ? { ...item, title: '改過的竹籃' } : item);
    const { candidates, changed } = applySuggestions(edited, ['木盒', '竹籃', '便當', '自己選的'].map(title => ({ title, category_id: FOOD })), UNC);
    expect(changed).toBe(2);
    expect(candidates.map(item => item.source)).toEqual(['AI', 'NONE', 'AI', 'KEYWORD', 'USER']);
    expect(applySuggestions(list, [{ title: '木盒', category_id: null }], UNC).changed).toBe(0);
  });
  it('maps error codes to messages', () => {
    expect(['AI_DAILY_LIMIT', 'LLM_QUOTA_EXHAUSTED', 'LLM_UNAVAILABLE', 'UPSTREAM_UNAVAILABLE', 'SPACE_ARCHIVED'].map(aiErrorKey))
      .toEqual(['limit', 'unavailable', 'unavailable', 'unavailable', 'archived']);
  });
});
