import { RateBook } from '../exchange-rates/rate-book';
import { aggregateRows, convertAll, dayRows, describeConversion, EntryRow, titleRows } from './analysis-conversion';
import { analysisRange } from './analysis-period';

const range = analysisRange('month', '2026-02-10', '2026-02-20');
const row = (currency: string, day: string, amount: number, change: Partial<EntryRow> = {}): EntryRow =>
  ({ kind: 'PERSONAL', currency, day, category_id: 'food', title: 'Lunch', amount: String(amount), correction: false, ...change });
const book = new RateBook();
book.set('2026-02-05', [{ currency: 'JPY', units: 200_500_000_000n }]);
book.set('2026-01-28', [{ currency: 'JPY', units: 300_000_000_000n }]);

it('rounds every entry before adding, and leaves the main currency as it is', () => {
  // 3 yen are 60.15 cents each time: 60 + 60, not 120.3 rounded.
  const rows = convertAll([row('JPY', '2026-02-05', 3), row('JPY', '2026-02-05', 3), row('TWD', '2026-02-05', 33)], 'TWD', book);
  expect(rows.map(item => item.minor)).toEqual([60n, 60n, 33n]);
  expect(dayRows(rows)).toEqual([{ day: '2026-02-05', amount: '153', count: 3 }]);
  expect(describeConversion(rows, 'TWD', 3)).toEqual({ approximate: true, main_currency: 'TWD', source: 'FAWAZ', converted_count: 2, pending_dates: 3,
    unconverted: { count: 0, by_currency: [] }, oldest_rate_date: '2026-02-05', newest_rate_date: '2026-02-05' });
});

it('keeps what cannot be converted out of every number, and lists it in its own currency', () => {
  const rows = convertAll([row('JPY', '2026-02-06', 100), row('KWD', '2026-02-06', 1500), row('KWD', '2026-02-07', 500), row('JPY', '2026-02-20', 100)], 'TWD', book);
  expect(aggregateRows(rows, 'month', range, 'TWD')).toHaveLength(1);
  expect(titleRows(rows)).toHaveLength(1); expect(dayRows(rows)).toHaveLength(1);
  expect(describeConversion(rows, 'TWD', 3).unconverted).toEqual({ count: 3, by_currency: [{ currency: 'JPY', amount: '100' }, { currency: 'KWD', amount: '2000' }] });
  expect(describeConversion([], 'TWD', 0)).toMatchObject({ converted_count: 0, oldest_rate_date: null, newest_rate_date: null });
});

it('puts entries in their period, the compared days apart, and does not count corrections', () => {
  const rows = convertAll([row('JPY', '2026-01-28', 100), row('TWD', '2026-01-20', 5), row('JPY', '2026-02-05', -100, { correction: true })], 'TWD', book);
  expect(aggregateRows(rows, 'month', range, 'TWD').map(({ bucket, amount, compared, count }) => ({ bucket, amount, compared, count }))).toEqual([
    { bucket: '2026-01-01', amount: '3000', compared: '0', count: 1 }, { bucket: '2026-01-01', amount: '5', compared: '5', count: 1 },
    { bucket: '2026-02-01', amount: '-2005', compared: '0', count: 0 }]);
});
