import { textSchema, TEXT_SYSTEM_PROMPT } from '../personal-imports/text-parse';
import { matchPayer, PayerCandidate, readSharedTextAnswer, SHARED_TEXT_SYSTEM_PROMPT, sharedTextSchema, sharedTextUserMessage } from './shared-text-parse';

const food = '20000000-0000-4000-8000-000000000001';
const people = (...names: string[]): PayerCandidate[] => names.map(name => ({ userId: name, displayName: name }));
const match = (text: string | null, ...names: string[]) => matchPayer(text, people('Edward', ...names), 'Edward');

describe('who paid', () => {
  it('is the caller when the text names nobody', () => {
    expect(match(null, '小明')).toEqual({ status: 'DEFAULT_ME', user_id: 'Edward', text: null });
    for (const text of ['', '  ', '先付', '我', '我先付', 'I paid', 'Me', '私が払った']) expect(match(text, '小明')).toMatchObject({ status: 'DEFAULT_ME', user_id: 'Edward' });
  });
  it.each([
    ['小明', '小明'], [' 小明 ', '小明'], ['小明先付', '小明'], ['小明付', '小明'], ['小明請客', '小明'], ['小明買單', '小明'], ['小明出', '小明'],
    ['ken', 'Ken'], ['ＫＥＮ', 'Ken'], ['Ken paid', 'Ken'], ['KEN  PAID', 'Ken'], ['Ken’s treat', 'Ken'], ['健が払った', '健'], ['健さんが払いました', '健'],
    ['小出', '小出'], ['小出先付', '小出'],
  ])('%s is the member %s', (text, name) => expect(match(text, name, '阿華')).toEqual({ status: 'MATCHED', user_id: name, text }));
  it('matches part of a name when only one member fits', () => {
    expect(match('王小明 小明', '小明', '阿華')).toMatchObject({ status: 'MATCHED', user_id: '小明' });
    expect(match('ken', 'Ken Wang', '阿華')).toMatchObject({ status: 'MATCHED', user_id: 'Ken Wang' });
  });
  it('prefers the exact name over a longer one', () => {
    expect(match('小明', '小明', '王小明')).toMatchObject({ status: 'MATCHED', user_id: '小明' });
  });
  it('leaves the caller as the payer when several or none fit', () => {
    expect(match('Ken', 'Ken Wang', 'Ken Chen')).toEqual({ status: 'AMBIGUOUS', user_id: 'Edward', text: 'Ken' });
    expect(matchPayer('Ken', [{ userId: 'a', displayName: 'Ken' }, { userId: 'b', displayName: 'ken' }], 'me')).toMatchObject({ status: 'AMBIGUOUS', user_id: 'me' });
    expect(match('媽媽先付', '小明')).toEqual({ status: 'NOT_FOUND', user_id: 'Edward', text: '媽媽先付' });
  });
  it.each([
    ['安排晚餐', ['安'], null], ['安', ['安'], '安'], ['安付', ['安'], '安'], ['安買晚餐', ['安'], '安'], ['安 請大家', ['安'], '安'], ['平安', ['安'], null], ['小安付', ['安'], null],
    ['小安付', ['小安'], '小安'], ['小安付晚餐', ['小安', '安'], '小安'], ['小安買的', ['小安'], '小安'], ['小安排隊', ['小安'], null], ['大小安', ['小安'], null],
    ['Al paid', ['Al'], 'Al'], ['Alex paid', ['Al'], null], ['Alex paid', ['Al', 'Alex'], 'Alex'], ['Al paid', ['Alex'], null], ['Al 付晚餐', ['Al'], 'Al'],
    ['Alex and Sam', ['Alex'], 'Alex'], ['Alexander', ['Alex'], null], ['Ken', ['Ken Wang'], 'Ken Wang'], ['小明', ['王小明'], '王小明'], ['王小明', ['小明'], null],
  ])('%s among %j is %s', (text, names, found) => {
    expect(match(text, ...names)).toEqual(found ? { status: 'MATCHED', user_id: found, text } : { status: 'NOT_FOUND', user_id: 'Edward', text });
  });
  // Fix round 7: two Chinese characters or more that end one member's name are that member.
  it.each([
    ['小明付晚餐 900', ['王小明'], '王小明'], ['小明', ['王小明', '阿華'], '王小明'], ['小明先付', ['王小明'], '王小明'], ['阿華請喝飲料', ['陳阿華', '王小明'], '陳阿華'],
    ['小明さんが払った', ['王小明'], '王小明'], [' 小明 請大家', ['王小明'], '王小明'], ['小明買的', ['歐陽小明'], '歐陽小明'], ['陽小明', ['歐陽小明'], '歐陽小明'],
    ['小明付晚餐', ['小明', '王小明'], '小明'], ['媽媽買單', ['小安媽媽'], '小安媽媽'], ['小明付', ['Ming 王小明'], 'Ming 王小明'],
    ['明付', ['王小明'], null], ['明', ['王小明'], null], ['安排晚餐', ['王安', '林安排隊'], null], ['王小', ['王小明'], null], ['李小明付', ['王小明'], null],
    ['小明天付', ['王小明'], null], ['大阿華付', ['陳阿華'], null], ['華請喝飲料', ['陳阿華'], null], ['en paid', ['Ken'], null],
  ])('%s among %j ends the name of %s', (text, names, found) => {
    expect(match(text, ...names)).toEqual(found ? { status: 'MATCHED', user_id: found, text } : { status: 'NOT_FOUND', user_id: 'Edward', text });
  });
  it('does not choose between two members whose names end alike', () => {
    for (const text of ['小明付', '小明', '小明付晚餐 900']) expect(match(text, '王小明', '李小明')).toEqual({ status: 'AMBIGUOUS', user_id: 'Edward', text });
    expect(matchPayer('小明付', people('王小明', '阿華'), '王小明')).toMatchObject({ status: 'DEFAULT_ME', user_id: '王小明' });
  });
  it('is the default when the name is the caller', () => {
    expect(match('edward paid', '小明')).toEqual({ status: 'DEFAULT_ME', user_id: 'Edward', text: 'edward paid' });
  });
});

describe('the shared answer', () => {
  const entry = { title: '晚餐', amount_parts: [900], date: '2026-12-22', date_stated: true, category_id: food, is_refund_or_income: false, payer_text: '小明' };
  it('reads payer_text and keeps the checks of a personal answer', () => {
    expect(readSharedTextAnswer({ entries: [entry, { ...entry, payer_text: null }, { ...entry, payer_text: '  ' }] }, [food])?.map(row => row.payer_text)).toEqual(['小明', null, null]);
    expect(readSharedTextAnswer({ entries: [] }, [food])).toEqual([]);
    const { payer_text: _payer, ...without } = entry;
    for (const bad of [null, {}, [], { entries: [null] }, { entries: [without] }, { entries: [entry], more: 1 }, { entries: [{ ...entry, extra: 1 }] },
      { entries: [{ ...entry, payer_text: 3 }] }, { entries: [{ ...entry, payer_text: 'x'.repeat(201) }] }, { entries: [{ ...entry, category_id: 'other' }] }]) {
      expect(readSharedTextAnswer(bad, [food])).toBeNull();
    }
  });
  it('asks for payer_text on top of the personal schema and rules, without changing them', () => {
    const before = JSON.stringify(textSchema([food]));
    const items = sharedTextSchema([food]).properties.entries.items;
    expect(items.required).toContain('payer_text');
    expect(items.properties.payer_text).toEqual({ type: ['string', 'null'] });
    expect(JSON.stringify(textSchema([food]))).toBe(before);
    expect(SHARED_TEXT_SYSTEM_PROMPT.startsWith(TEXT_SYSTEM_PROMPT)).toBe(true);
  });
  it('sends the text, dates, currency and categories only', () => {
    expect(Object.keys(JSON.parse(sharedTextUserMessage({ today: '2026-12-22', currency: 'TWD', categories: [{ id: food, name: '飲食' }], text: '晚餐 900' }))).sort())
      .toEqual(['categories', 'currency', 'recent_days', 'text', 'today']);
  });
});
