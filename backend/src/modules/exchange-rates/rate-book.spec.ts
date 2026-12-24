import { isSettled } from './exchange-rates.service';
import { convertMinor, RateBook } from './rate-book';

const units = (rate: number) => BigInt(Math.round(rate * 1e8));
const book = () => {
  const rates = new RateBook();
  // Thursday, then a long weekend, then Tuesday without yen.
  rates.set('2026-02-26', [{ currency: 'USD', units: units(31.225) }, { currency: 'JPY', units: units(0.2001) }]);
  rates.set('2026-02-28', []);
  rates.set('2026-03-03', [{ currency: 'USD', units: units(32) }]);
  return rates;
};

it('uses the last board on or before the day, at most seven days back', () => {
  const rates = book(); const day = (on: string, from = 'USD', to = 'TWD') => rates.find(on, from, to)?.day ?? null;
  expect(day('2026-02-25')).toBeNull();
  expect(day('2026-02-26')).toBe('2026-02-26');
  expect(day('2026-03-02')).toBe('2026-02-26');
  expect(day('2026-03-03')).toBe('2026-03-03');
  expect(day('2026-03-10')).toBe('2026-03-03');
  expect(day('2026-03-11')).toBeNull();
  // The board of the 3rd has no yen, so yen looks further back, and dollars to yen need one board with both.
  expect(day('2026-03-05', 'JPY')).toBe('2026-02-26');
  expect(day('2026-03-05', 'USD', 'JPY')).toBe('2026-02-26');
  expect(day('2026-03-06', 'JPY')).toBeNull();
  expect(day('2026-02-26', 'KWD')).toBeNull();
});

it.each([
  // amount in minor units, from, to, TWD per unit of each, expected minor units
  ['10.00 USD', 1000n, 'USD', 'TWD', 31.225, 1, 31225n],
  ['1,000 JPY', 1000n, 'JPY', 'TWD', 0.2001, 1, 20010n],
  ['50,000 KRW', 50000n, 'KRW', 'TWD', 0.02208, 1, 110400n],
  ['100,000 VND', 100000n, 'VND', 'TWD', 0.001175, 1, 11750n],
  ['300 TWD to USD', 30000n, 'TWD', 'USD', 1, 31.225, 961n],
  ['300 TWD to JPY', 30000n, 'TWD', 'JPY', 1, 0.2001, 1499n],
  ['10.00 USD to JPY, through TWD', 1000n, 'USD', 'JPY', 31.225, 0.2001, 1560n],
  ['1,000 JPY to USD, through TWD', 1000n, 'JPY', 'USD', 0.2001, 31.225, 641n],
  ['half a unit goes up', 1n, 'JPY', 'TWD', 0.005, 1, 1n],
  ['and away from zero for a correction', -1n, 'JPY', 'TWD', 0.005, 1, -1n],
  ['less than half goes down', 1n, 'JPY', 'TWD', 0.0049, 1, 0n],
] as const)('converts %s', (_name, amount, from, to, a, b, expected) => {
  expect(convertMinor(amount, from, to, { from: units(a), to: units(b) })).toBe(expected);
});

it('asks again for the board of today after an hour, and never for one read after its day', () => {
  const now = new Date('2026-02-26T08:00:00Z'); const read = (at: string) => ({ fetchedAt: new Date(at) });
  expect(isSettled('2026-02-26', undefined, now)).toBe(false);
  expect(isSettled('2026-02-26', read('2026-02-26T07:01:00Z'), now)).toBe(true);
  expect(isSettled('2026-02-26', read('2026-02-26T06:59:00Z'), now)).toBe(false);
  expect(isSettled('2026-02-25', read('2026-02-25T06:59:00Z'), now)).toBe(false);
  // Midnight in Taipei is 16:00 UTC.
  expect(isSettled('2026-02-25', read('2026-02-25T16:01:00Z'), now)).toBe(true);
});
