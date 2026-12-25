import { beforeEach, expect, it, vi } from 'vitest';
import { loadAnalysis } from './analysis-queries';

vi.mock('server-only', () => ({}));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'en' }));
const mocks = vi.hoisted(() => ({ read: vi.fn(), cookie: undefined as string | undefined }));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => name === 'mimic.analysis.currency' && mocks.cookie ? { value: mocks.cookie } : undefined }) }));
vi.mock('@/shared/api/authenticated-server-api', () => ({ authenticatedServerApi: mocks.read }));
const id = '30000000-0000-4000-8000-000000000001';
let converted = true;
beforeEach(() => {
  converted = true; mocks.cookie = undefined; mocks.read.mockReset();
  mocks.read.mockImplementation(async (path: string) => {
    if (path === '/me') return { id, email: 'a@example.com' };
    if (path.startsWith('/me/taxonomy')) return [{ id, canonical_id: id, kind: 'CATEGORY', scope: 'SYSTEM', status: 'ACTIVE', name: 'Food', version: 1 }];
    if (path === '/me/preferences/money') return { main_currency: 'USD' };
    const conversion = converted ? { approximate: true, main_currency: 'USD', source: 'FAWAZ', converted_count: 1, pending_dates: 0, unconverted: { count: 0, by_currency: [] }, oldest_rate_date: '2026-12-01', newest_rate_date: '2026-12-01' } : undefined;
    const currency = converted ? 'USD' : 'JPY';
    if (path.startsWith('/me/analysis/entries')) return { category: { id, name: 'Food' }, currency, truncated: false, entries: [], conversion };
    return { period: 'month', scope: 'all', currency, currencies: ['JPY', 'TWD'], currency_counts: [{ currency: 'JPY', count: 2 }, { currency: 'TWD', count: 5 }],
      range: { start: '2026-12-01', end: '2026-12-31', days_elapsed: 24, current: true, today: '2026-12-24' }, previous_range: { start: '2026-11-01', end: '2026-11-24' },
      summary: { total: '0', personal: '0', shared: '0', previous_total: '0', count: 0 }, categories: [], places: [], pools: [], deduped_count: 0, days: [], conversion,
      trend: ['07', '08', '09', '10', '11', '12'].map(month => ({ start: `2026-${month}-01`, amount_minor: '0', categories: [] })) };
  });
});
const load = (params: { currency?: string; prefer?: string; category?: string } = {}) => loadAnalysis({ period: 'month', scope: 'all', ...params });
/** The analysis requests of one page load. */
const asked = async (params?: Parameters<typeof load>[0]) => {
  mocks.read.mockClear(); await load(params);
  return mocks.read.mock.calls.map(call => call[0] as string).filter(path => path.startsWith('/me/analysis?'));
};

it('asks once, whatever decides the currency', async () => {
  const start = '/me/analysis?period=month&scope=all';
  expect(await asked()).toEqual([`${start}&detail=2&prefer=AUTO&locale=en`]);
  mocks.cookie = `${id}.JPY`;
  expect(await asked()).toEqual([`${start}&detail=2&prefer=JPY&locale=en`]);
  expect((await load()).remembered).toBe('JPY');
  mocks.cookie = `${id}.CONVERTED`;
  expect(await asked()).toEqual([`${start}&detail=2&prefer=CONVERTED&locale=en`]);
  // The address goes before the cookie, a picked currency before both.
  expect(await asked({ prefer: 'TWD' })).toEqual([`${start}&detail=2&prefer=TWD&locale=en`]);
  expect(await asked({ currency: 'TWD' })).toEqual([`${start}&currency=TWD&detail=2&locale=en`]);
});

it('ignores the cookie of another reader, and a broken one', async () => {
  for (const cookie of ['30000000-0000-4000-8000-000000000002.JPY', `${id}.yen`, 'JPY', `${id}.JPY&x=1`]) {
    mocks.cookie = cookie;
    expect((await asked())[0]).toContain('&prefer=AUTO&');
  }
});

it('names the reader, and does without when that read fails', async () => {
  expect((await load()).userId).toBe(id);
  mocks.cookie = `${id}.JPY`;
  const read = mocks.read.getMockImplementation()!;
  mocks.read.mockImplementation(async (path: string) => { if (path === '/me') throw new Error('down'); return read(path); });
  expect(await load()).toMatchObject({ userId: null, remembered: null });
});

it('reads the category names in the interface language', async () => {
  expect((await load()).names).toEqual({ [id]: 'Food' });
  expect(mocks.read.mock.calls.map(call => call[0] as string)).toContain('/me/taxonomy?kind=CATEGORY&include_inactive=true&locale=en');
  const read = mocks.read.getMockImplementation()!;
  mocks.read.mockImplementation(async (path: string) => { if (path.startsWith('/me/taxonomy')) throw new Error('down'); return read(path); });
  expect((await load()).names).toEqual({});
});

it('lists entries as the page is shown', async () => {
  const entries = async () => { mocks.read.mockClear(); await load({ category: id }); return mocks.read.mock.calls.map(call => call[0] as string).find(path => path.startsWith('/me/analysis/entries')); };
  expect(await entries()).toMatch(/currency=CONVERTED&detail=2&/);
  converted = false;
  expect(await entries()).toMatch(/currency=JPY&locale=en&category_id=/);
});
