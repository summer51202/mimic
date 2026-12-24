import { analysisRange } from './analysis-period';
import { AggregateRow, currencyCounts, defaultCurrency, everyDay, summarize, topPlaces, trendCategories } from './analysis-summary';

const range = analysisRange('month', '2026-12-01', '2026-12-23');
const row = (over: Partial<AggregateRow>): AggregateRow => ({ currency: 'TWD', kind: 'PERSONAL', bucket: '2026-12-01', category_id: 'food', amount: '100', compared: over.amount ?? '100', count: 1, ...over });
const category = (id: string) => ({ id: id === 'old-food' ? 'food' : id, name: id === 'old-food' ? 'Food' : id });

describe('analysis summary', () => {
  it('adds merged categories together and keeps the two sources apart', () => {
    const result = summarize([row({ amount: '300' }), row({ category_id: 'old-food', kind: 'SHARED', amount: '200' }),
      row({ category_id: 'travel', amount: '900', count: 2 }), row({ bucket: '2026-11-01', category_id: 'old-food', amount: '50' })], range, 'all', 'TWD', category);
    expect(result.summary).toEqual({ total: '1400', personal: '1200', shared: '200', previous_total: '50', count: 4 });
    expect(result.categories).toEqual([
      { category_id: 'travel', name: 'travel', personal_minor: '900', shared_minor: '0', previous_minor: '0' },
      { category_id: 'food', name: 'food', personal_minor: '300', shared_minor: '200', previous_minor: '50' }]);
    expect(result.trend.map(item => item.amount_minor)).toEqual(['0', '0', '0', '0', '50', '1400']);
  });
  it('compares with the counted days only, while the trend keeps whole periods', () => {
    const result = summarize([row({ amount: '300' }), row({ bucket: '2026-11-01', amount: '900', compared: '200' })], range, 'all', 'TWD', category);
    expect(result.summary.previous_total).toBe('200');
    expect(result.categories[0].previous_minor).toBe('200');
    expect(result.trend[4].amount_minor).toBe('900');
  });
  it('keeps to one currency and one scope', () => {
    const rows = [row({}), row({ currency: 'JPY', amount: '999' }), row({ kind: 'SHARED', amount: '7' })];
    expect(summarize(rows, range, 'personal', 'TWD', category).summary).toMatchObject({ total: '100', shared: '0', count: 1 });
    expect(summarize(rows, range, 'shared', 'TWD', category).summary).toMatchObject({ total: '7', personal: '0', count: 1 });
  });
  it('subtracts signed corrections without counting them', () => {
    const rows = [row({ kind: 'SHARED', amount: '600' }), row({ kind: 'SHARED', amount: '-250', count: 0 })];
    expect(summarize(rows, range, 'all', 'TWD', category).summary).toMatchObject({ total: '350', count: 1 });
  });
  it('returns zeros and six periods for an empty period', () => {
    expect(summarize([], range, 'all', 'TWD', category)).toEqual({ categories: [],
      summary: { total: '0', personal: '0', shared: '0', previous_total: '0', count: 0 },
      trend: range.trend.map(start => ({ start, amount_minor: '0' })) });
  });
  it('picks the currency with the most records this period, then the most whole units', () => {
    const rows = [row({ currency: 'JPY', amount: '1000' }), row({ currency: 'TWD', amount: '50000' }), row({ currency: 'JPY', bucket: '2026-11-01', amount: '99999999', count: 9 })];
    expect(defaultCurrency(rows, range.start, ['JPY', 'TWD'])).toBe('JPY');
    expect(defaultCurrency([...rows, row({ kind: 'SHARED', amount: '1' })], range.start, ['JPY', 'TWD'])).toBe('TWD');
    expect(currencyCounts(rows, range.start, ['JPY', 'TWD', 'USD'])).toEqual([{ currency: 'JPY', count: 1 }, { currency: 'TWD', count: 1 }, { currency: 'USD', count: 0 }]);
    expect(defaultCurrency([], range.start, ['JPY', 'TWD'])).toBe('JPY');
    expect(defaultCurrency([], range.start, [])).toBe('TWD');
  });
});

describe('detail', () => {
  const keyed = (id: string) => ({ id: category(id).id, systemKey: id === 'mine' ? null : `category.${category(id).id}` });
  it('splits each trend amount by category, merged ones together', () => {
    const rows = [row({ amount: '300' }), row({ category_id: 'old-food', kind: 'SHARED', amount: '-50', count: 0 }), row({ category_id: 'mine', amount: '900' }),
      row({ bucket: '2026-10-01', amount: '40' }), row({ bucket: '2026-10-01', category_id: 'mine', amount: '5' }), row({ bucket: '2026-10-01', category_id: 'mine', amount: '-5' }),
      row({ currency: 'JPY', amount: '7' })];
    const split = trendCategories(rows, range, 'all', 'TWD', keyed);
    expect(split[5]).toEqual([{ category_id: 'mine', system_key: null, amount_minor: '900' }, { category_id: 'food', system_key: 'category.food', amount_minor: '250' }]);
    expect(split[3]).toEqual([{ category_id: 'food', system_key: 'category.food', amount_minor: '40' }]);
    expect(split.map(parts => parts.reduce((sum, part) => sum + BigInt(part.amount_minor), 0n).toString()))
      .toEqual(summarize(rows, range, 'all', 'TWD', category).trend.map(item => item.amount_minor));
    expect(trendCategories(rows, range, 'shared', 'TWD', keyed)[5]).toEqual([{ category_id: 'food', system_key: 'category.food', amount_minor: '-50' }]);
  });
  it('lists every day of the period, the days to come too', () => {
    const days = everyDay([{ day: '2026-12-23', amount: '-5', count: 0 }], range);
    expect(days).toHaveLength(31);
    expect([days[0], days[22], days[30]]).toEqual([{ date: '2026-12-01', amount_minor: '0', count: 0 },
      { date: '2026-12-23', amount_minor: '-5', count: 0 }, { date: '2026-12-31', amount_minor: '0', count: 0 }]);
  });
});

describe('places', () => {
  const title = (name: string, amount: string, count: number, kind: 'PERSONAL' | 'SHARED' = 'PERSONAL', last_on = '2026-12-01') => ({ kind, title: name, amount, count, last_on });
  it('groups branches under the most used title and marks shared ones', () => {
    expect(topPlaces([title('全聯-信義店', '300', 1), title('全聯', '500', 3), title('全聯 內湖店', '100', 1), title('鼎泰豐', '700', 1, 'SHARED')])).toEqual([
      { name: '全聯', count: 5, amount_minor: '900', has_shared: false }, { name: '鼎泰豐', count: 1, amount_minor: '700', has_shared: true }]);
  });
  it('keeps five and leaves out places corrected to nothing', () => {
    const rows = ['A1', 'B2', 'C3', 'D4', 'E5', 'F6'].map((name, index) => title(name, String(100 + index), 1));
    expect(topPlaces([...rows, title('Void', '10', 1), title('Void', '-10', 0)]).map(place => place.name)).toEqual(['F6', 'E5', 'D4', 'C3', 'B2']);
  });
});
