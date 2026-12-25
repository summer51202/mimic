import { PrismaService } from '../prisma/prisma.service';
import { BUDGET_MS, ExchangeRatesService, isSettled, PARALLEL } from './exchange-rates.service';
import { shiftDay } from './rate-book';
import { RateSource, RateSourceError } from './rate-source';

const rates = [{ currency: 'USD', units: 32_000_000_000_000n }];
const daysOf = (from: string, count: number) => Array.from({ length: count }, (_, index) => ({ currency: 'USD', day: shiftDay(from, index) }));

/** The two tables, in memory. */
function setup(answer: (day: string) => Promise<typeof rates | null>) {
  const stored = new Map<string, { rateDate: Date; open: boolean; fetchedAt: Date }>();
  const key = (date: Date) => date.toISOString().slice(0, 10);
  const exchangeRateDay = {
    findMany: async () => [...stored.values()], findUnique: async ({ where }: { where: { rateDate: Date } }) => stored.get(key(where.rateDate)) ?? null,
    upsert: async ({ create }: { create: { rateDate: Date; open: boolean; fetchedAt: Date } }) => { stored.set(key(create.rateDate), create); },
  };
  const prisma = { exchangeRateDay, exchangeRate: { createMany: jest.fn() }, $transaction: (work: (tx: unknown) => Promise<void>) => work(prisma) };
  let running = 0; const seen = { asked: [] as string[], most: 0 };
  const source = { enabled: true, fetchDay: async (day: string) => {
    seen.asked.push(day); running += 1; seen.most = Math.max(seen.most, running);
    try { return await answer(day); } finally { running -= 1; }
  } };
  return { stored, seen, service: new ExchangeRatesService(prisma as unknown as PrismaService, source as unknown as RateSource) };
}
const after = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-25T04:00:00Z') }));
afterEach(() => jest.useRealTimers());

/** Runs the clock until `work` is done; returns how long that took. */
async function timed<T>(work: Promise<T>): Promise<[T, number]> {
  const started = Date.now(); let done = false; void work.finally(() => { done = true; });
  await jest.advanceTimersByTimeAsync(0);
  while (!done) await jest.advanceTimersByTimeAsync(100);
  return [await work, Date.now() - started];
}

it('waits six seconds at most, says what is missing, and fetches the rest in the background', async () => {
  const { service, seen, stored } = setup(async () => { await after(1000); return rates; });
  const need = [daysOf('2025-03-01', 60)];
  const [missing, took] = await timed(service.ensure(need, 'TWD', 400));
  expect(took).toBeLessThanOrEqual(BUDGET_MS + 100);
  // Four more may arrive while the clock moves on.
  expect(missing - (60 - stored.size)).toBeLessThanOrEqual(PARALLEL); expect(missing).toBeGreaterThan(30); expect(stored.size).toBeGreaterThanOrEqual(20);
  await timed(service.idle());
  expect(stored.size).toBe(60); expect(seen.asked).toHaveLength(60); expect(seen.most).toBe(PARALLEL);
  expect(await service.pending(need, 'TWD')).toBe(0);
  expect((await timed(service.ensure(need, 'TWD', 400)))[0]).toBe(0);
  expect(seen.asked).toHaveLength(60);
});

it('answers after the given number of days, the first group first', async () => {
  const { service, seen, stored } = setup(async () => { await after(10); return rates; });
  const [missing] = await timed(service.ensure([daysOf('2025-12-01', 31), daysOf('2025-07-01', 100)], 'TWD', 31));
  expect(seen.asked.slice(0, 31).every(day => day >= '2025-12-01')).toBe(true);
  expect(missing).toBeGreaterThan(90); expect(missing).toBeLessThanOrEqual(100);
  await timed(service.idle()); expect(stored.size).toBe(131);
});

it('shares four requests and one fetch a day between everybody', async () => {
  const { service, seen } = setup(async () => { await after(200); return rates; });
  await timed(Promise.all(['TWD', 'JPY', 'EUR'].map(main => service.ensure([daysOf('2025-03-01', 20)], main, 400))));
  await timed(service.idle());
  expect(seen.asked).toHaveLength(20); expect(seen.most).toBe(PARALLEL);
});

it('goes back over empty days, but not for more than a week, and never before the first day', async () => {
  const { service, seen, stored } = setup(async day => day === '2025-03-01' ? rates : null);
  expect((await timed(service.ensure([[{ currency: 'USD', day: '2025-03-04' }, { currency: 'USD', day: '2025-06-20' }]], 'TWD', 31)))[0]).toBe(0);
  expect(seen.asked.filter(day => day < '2025-04').sort()).toEqual(['2025-03-01', '2025-03-02', '2025-03-03', '2025-03-04']);
  expect(seen.asked.filter(day => day > '2025-04')).toHaveLength(8);
  const before = seen.asked.length;
  expect((await timed(service.ensure([[{ currency: 'USD', day: '2024-02-20' }, { currency: 'USD', day: '2024-03-03' }, { currency: 'USD', day: '2027-03-01' }]], 'TWD', 31)))[0]).toBe(0);
  expect(seen.asked.slice(before).sort()).toEqual(['2024-03-02', '2024-03-03']);
  expect(stored.has('2024-03-01')).toBe(false);
});

it('stops after four failures in a row, waits before it asks again, and counts what is missing', async () => {
  let down = true;
  const { service, seen } = setup(async () => { if (down) throw new RateSourceError('NETWORK'); return rates; });
  const need = [daysOf('2025-03-01', 4)];
  expect((await timed(service.ensure(need, 'TWD', 31)))[0]).toBe(4);
  expect((await timed(service.ensure(need, 'TWD', 31)))[0]).toBe(4);
  expect(seen.asked).toHaveLength(4);
  await jest.advanceTimersByTimeAsync(11_000); down = false;
  expect((await timed(service.ensure(need, 'TWD', 31)))[0]).toBe(0);
});

it('asks for nothing without a foreign entry, or for a code that is not money', async () => {
  const { service, seen } = setup(async () => rates);
  expect(await service.ensure([[{ currency: 'TWD', day: '2025-03-01' }, { currency: 'ABC', day: '2025-03-01' }]], 'TWD', 31)).toBe(0);
  expect(seen.asked).toEqual([]);
});

it('never asks again for a day with rates, and for an empty one hourly while it is new', () => {
  const now = new Date('2026-02-26T08:00:00Z'); const read = (at: string, open = false) => ({ open, fetchedAt: new Date(at) });
  expect(isSettled('2026-02-26', undefined, now)).toBe(false);
  expect(isSettled('2026-02-26', read('2026-02-26T01:00:00Z', true), now)).toBe(true);
  expect(isSettled('2026-02-26', read('2026-02-26T07:01:00Z'), now)).toBe(true);
  expect(isSettled('2026-02-26', read('2026-02-26T06:59:00Z'), now)).toBe(false);
  expect(isSettled('2026-02-25', read('2026-02-26T06:59:00Z'), now)).toBe(false);
  // Midnight in Taipei is 16:00 UTC; from the second day after on it is final.
  expect(isSettled('2026-02-24', read('2026-02-25T15:59:00Z'), now)).toBe(false);
  expect(isSettled('2026-02-24', read('2026-02-25T16:01:00Z'), now)).toBe(true);
});
