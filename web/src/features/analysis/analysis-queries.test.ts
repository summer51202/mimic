import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { loadAnalysis } from './analysis-queries';

vi.mock('server-only', () => ({}));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'en' }));
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('@/shared/api/authenticated-server-api', () => ({ authenticatedServerApi: mocks.read }));
const id = '30000000-0000-4000-8000-000000000001';
let yen = 2; let main: string | null = null;
beforeEach(() => {
  yen = 2; main = null; mocks.read.mockReset();
  mocks.read.mockImplementation(async (path: string) => {
    if (path === '/me') return { id, email: 'a@example.com' };
    if (path.startsWith('/me/taxonomy')) return [{ id, canonical_id: id, kind: 'CATEGORY', scope: 'SYSTEM', status: 'ACTIVE', name: 'Food', version: 1 }];
    if (path === '/me/preferences/money') { if (!main) throw new ApiError(404, 'NOT_FOUND'); return { main_currency: main }; }
    const asked = new URL(path, 'http://x').searchParams.get('currency') ?? 'TWD';
    const conversion = asked === 'CONVERTED' ? { approximate: true, main_currency: 'USD', source: 'BOT', converted_count: 1, unconverted: { count: 0, by_currency: [] }, oldest_rate_date: '2026-12-01', newest_rate_date: '2026-12-01' } : undefined;
    const currency = conversion ? 'USD' : asked;
    if (path.startsWith('/me/analysis/entries')) return { category: { id, name: 'Food' }, currency, truncated: false, entries: [], conversion };
    if (asked === 'USD') throw new ApiError(400, 'ANALYSIS_CURRENCY_INVALID');
    return { period: 'month', scope: 'all', currency, currencies: ['JPY', 'TWD'], currency_counts: [{ currency: 'JPY', count: yen }, { currency: 'TWD', count: 5 }],
      range: { start: '2026-12-01', end: '2026-12-31', days_elapsed: 24, current: true, today: '2026-12-24' }, previous_range: { start: '2026-11-01', end: '2026-11-24' },
      summary: { total: '0', personal: '0', shared: '0', previous_total: '0', count: 0 }, categories: [], places: [], pools: [], deduped_count: 0, days: [], conversion,
      trend: ['07', '08', '09', '10', '11', '12'].map(month => ({ start: `2026-${month}-01`, amount_minor: '0', categories: [] })) };
  });
});
const currency = async (params: { currency?: string; prefer?: string }) => (await loadAnalysis({ period: 'month', scope: 'all', ...params })).data.currency;

it('uses the preferred currency only where the period has records in it', async () => {
  expect(await currency({})).toBe('TWD');
  expect(await currency({ prefer: 'JPY' })).toBe('JPY');
  expect(await currency({ prefer: 'USD' })).toBe('TWD');
  yen = 0;
  expect(await currency({ prefer: 'JPY' })).toBe('TWD');
  // A currency picked in the menu is shown even when it is empty.
  expect(await currency({ currency: 'JPY' })).toBe('JPY');
  await expect(currency({ currency: 'USD' })).rejects.toMatchObject({ status: 400 });
});

it('names the reader, and does without when that read fails', async () => {
  expect((await loadAnalysis({ period: 'month', scope: 'all' })).userId).toBe(id);
  const read = mocks.read.getMockImplementation()!;
  mocks.read.mockImplementation(async (path: string) => { if (path === '/me') throw new Error('down'); return read(path); });
  expect((await loadAnalysis({ period: 'month', scope: 'all' })).userId).toBeNull();
});

it('asks for the parts of every bar, with the category names in the interface language', async () => {
  expect((await loadAnalysis({ period: 'month', scope: 'all' })).names).toEqual({ [id]: 'Food' });
  const paths = mocks.read.mock.calls.map(call => call[0] as string);
  expect(paths.find(path => path.startsWith('/me/analysis?'))).toContain('&detail=2&locale=en');
  expect(paths.find(path => path.startsWith('/me/taxonomy'))).toBe('/me/taxonomy?kind=CATEGORY&include_inactive=true&locale=en');
  const read = mocks.read.getMockImplementation()!;
  mocks.read.mockImplementation(async (path: string) => { if (path.startsWith('/me/taxonomy')) throw new Error('down'); return read(path); });
  expect((await loadAnalysis({ period: 'month', scope: 'all' })).names).toEqual({});
});

it('converts by default where the period has records in two currencies, unless one was preferred', async () => {
  main = 'USD';
  const load = async (params: { currency?: string; prefer?: string; category?: string } = {}) => loadAnalysis({ period: 'month', scope: 'all', ...params });
  expect((await load()).data).toMatchObject({ currency: 'USD', conversion: { main_currency: 'USD' } });
  expect((await load()).mainCurrency).toBe('USD');
  expect((await load({ prefer: 'JPY' })).data.currency).toBe('JPY');
  expect((await load({ prefer: 'CONVERTED' })).data.conversion).toBeDefined();
  expect((await load({ currency: 'TWD' })).data.conversion).toBeUndefined();
  mocks.read.mockClear();
  await load({ category: id });
  expect(mocks.read.mock.calls.map(call => call[0]).find(path => path.startsWith('/me/analysis/entries'))).toMatch(/currency=CONVERTED&detail=2&/);
  yen = 0;
  expect((await load()).data.conversion).toBeUndefined();
});

it('shows one currency when converting fails, and when the API cannot convert yet', async () => {
  expect((await loadAnalysis({ period: 'month', scope: 'all' }))).toMatchObject({ mainCurrency: null, data: { currency: 'TWD' } });
  main = 'USD';
  const read = mocks.read.getMockImplementation()!;
  mocks.read.mockImplementation(async (path: string) => { if (path.includes('currency=CONVERTED')) throw new ApiError(503, 'UPSTREAM_UNAVAILABLE'); return read(path); });
  expect((await loadAnalysis({ period: 'month', scope: 'all' })).data).toMatchObject({ currency: 'TWD' });
});
