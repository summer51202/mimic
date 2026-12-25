import { buildTextRows, readSuggestAnswer, readTextAnswer, recentDays, suggestUserMessage, TextEntry, textSchema, textUserMessage, toMinor } from './text-parse';

const food = '20000000-0000-4000-8000-000000000001';
const entry = (over: Partial<TextEntry> = {}): TextEntry =>
  ({ title: '拉麵', amount_parts: [280], date: '2026-12-22', date_stated: true, category_id: food, is_refund_or_income: false, ...over });
const build = (over: Partial<TextEntry>, text = '拉麵 280', currency = 'TWD') =>
  buildTextRows([entry(over)], { text, today: '2026-12-22', currency })[0];

describe('text entries', () => {
  it('adds the parts itself and converts to minor units per currency', () => {
    expect(build({ amount_parts: [95, 120] }, '牛奶 95、雞蛋 120')).toMatchObject({ amountMinor: '21500', amountPartsMinor: ['9500', '12000'], flags: [] });
    expect(build({ amount_parts: [280] }, 'ラーメン 280', 'JPY')).toMatchObject({ amountMinor: '280', flags: [] });
    expect(build({ amount_parts: [0.1, 0.2] }, '0.1 0.2')).toMatchObject({ amountMinor: '30' });
  });
  it('flags an amount that is not in the text, Chinese numerals included', () => {
    expect(build({ amount_parts: [280] }, '拉麵兩百八').flags).toEqual([]);
    expect(build({ amount_parts: [215] }, '牛奶 95、雞蛋 120').flags).toEqual(['AMOUNT_UNVERIFIED']);
    expect(build({ amount_parts: [95, 121] }, '牛奶 95、雞蛋 120').flags).toEqual(['AMOUNT_UNVERIFIED']);
  });
  it('marks missing amounts and decimals the currency does not have', () => {
    expect(build({ amount_parts: [] })).toMatchObject({ amountMinor: null, flags: ['AMOUNT_MISSING'] });
    expect(build({ amount_parts: [1.5] }, '1.5', 'JPY')).toMatchObject({ amountMinor: null, flags: ['AMOUNT_PRECISION'] });
    expect(build({ amount_parts: [1.234] }, '1.234')).toMatchObject({ amountMinor: null, flags: ['AMOUNT_PRECISION'] });
    expect([toMinor(12.5, 2), toMinor(12.5, 0), toMinor(1e21, 2)]).toEqual([1250n, null, null]);
  });
  it('flags an amount in another currency than the chest, row by row', () => {
    expect(build({ amount_parts: [50] }, '咖啡 50 美金')).toMatchObject({ amountMinor: '5000', flags: ['CURRENCY_MISMATCH'] });
    expect(build({ amount_parts: [50] }, '咖啡 50 美金', 'USD').flags).toEqual([]);
    expect(build({ amount_parts: [980] }, 'ラーメン 980円', 'JPY').flags).toEqual([]);
    expect(build({ amount_parts: [100] }, '便當 100 台幣', 'JPY').flags).toEqual(['CURRENCY_MISMATCH']);
    const rows = buildTextRows([entry({ amount_parts: [50] }), entry({ amount_parts: [50] })], { text: '早餐 50，咖啡 50 美金', today: '2026-12-22', currency: 'TWD' });
    expect(rows.map(row => row.flags)).toEqual([[], ['CURRENCY_MISMATCH']]);
    // "3 at 5 dollars each" repeats one place in the text.
    expect(build({ amount_parts: [5, 5, 5] }, '三杯咖啡每杯 5 美金').flags).toEqual(['CURRENCY_MISMATCH']);
  });
  it('takes a currency left at either end off the title', () => {
    expect(build({ title: '晚餐 美金', amount_parts: [50] }, '晚餐 50 美金')).toMatchObject({ title: '晚餐', flags: ['CURRENCY_MISMATCH'] });
    expect(build({ title: '晚餐 元', amount_parts: [50] }, '晚餐 50 元')).toMatchObject({ title: '晚餐', flags: [] });
    expect(build({ title: '美金', amount_parts: [50] }, '50 美金')).toMatchObject({ title: '', flags: ['TITLE_MISSING', 'CURRENCY_MISMATCH'] });
  });
  it('checks dates itself', () => {
    expect(build({ date: '2020-01-01', date_stated: false })).toMatchObject({ occurredOn: '2026-12-22', flags: ['DATE_ASSUMED'] });
    expect(build({ date: '2026-02-30' })).toMatchObject({ occurredOn: null, flags: ['DATE_INVALID'] });
    expect(build({ date: '2026-12-23' })).toMatchObject({ occurredOn: '2026-12-23', flags: ['DATE_FUTURE'] });
  });
  it('flags refunds and empty titles', () => {
    expect(build({ is_refund_or_income: true, title: ' ' }).flags).toEqual(['TITLE_MISSING', 'REFUND_OR_INCOME']);
  });
});

describe('answer checks', () => {
  const read = (value: unknown) => readTextAnswer(value, [food]);
  it('accepts a valid answer and an empty one', () => {
    expect(read({ entries: [entry(), entry({ category_id: null })] })).toHaveLength(2);
    expect(read({ entries: [] })).toEqual([]);
  });
  it.each([
    ['not an object', null], ['no entries', {}], ['extra root key', { entries: [], note: 'x' }],
    ['unknown category', { entries: [entry({ category_id: 'other' })] }], ['zero amount', { entries: [entry({ amount_parts: [0] })] }],
    ['text amount', { entries: [{ ...entry(), amount_parts: ['280'] }] }], ['extra key', { entries: [{ ...entry(), total: 1 }] }],
    ['missing key', { entries: [{ title: 'x' }] }], ['long title', { entries: [entry({ title: 'x'.repeat(201) })] }],
    ['31 entries', { entries: Array.from({ length: 31 }, () => entry()) }],
  ])('refuses %s', (_name, value) => expect(read(value)).toBeNull());
  it('reads suggestions by position', () => {
    expect(readSuggestAnswer({ suggestions: [{ index: 1, category_id: food }] }, [food], 2)).toEqual([null, food]);
    expect(readSuggestAnswer({ suggestions: [{ index: 2, category_id: food }] }, [food], 2)).toBeNull();
    expect(readSuggestAnswer({ suggestions: [{ index: 0, category_id: 'x' }] }, [food], 2)).toBeNull();
  });
});

describe('what is sent', () => {
  it('sends only the allowed fields', () => {
    const extra = { id: food, name: '飲食', ownerUserId: 'secret' };
    expect(Object.keys(JSON.parse(textUserMessage({ today: '2026-12-22', currency: 'TWD', categories: [extra], text: 'x' })))).toEqual(
      ['today', 'recent_days', 'currency', 'categories', 'text']);
    expect(JSON.parse(suggestUserMessage({ categories: [extra], titles: ['a'] }))).toEqual({ categories: [{ id: food, name: '飲食' }], titles: ['a'] });
  });
  it('lists the days back to the Monday of last week', () => {
    const days = recentDays('2026-12-22');
    expect(Object.keys(days)).toHaveLength(9);
    expect(days).toMatchObject({ '2026-12-22': 'Tuesday this_week', '2026-12-21': 'Monday this_week', '2026-12-18': 'Friday last_week', '2026-12-14': 'Monday last_week' });
    expect(Object.keys(recentDays('2026-12-20')).at(-1)).toBe('2026-12-07');
  });
  it('limits category ids with an enum and null', () => {
    expect(JSON.stringify(textSchema([food]))).toContain(`"enum":["${food}",null]`);
  });
});
