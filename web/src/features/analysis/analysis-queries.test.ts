import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError } from '@/shared/api/errors';
import { loadAnalysis } from './analysis-queries';

vi.mock('server-only', () => ({}));
vi.mock('next-intl/server', () => ({ getLocale: async () => 'en' }));
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('@/shared/api/authenticated-server-api', () => ({ authenticatedServerApi: mocks.read }));
const id = '30000000-0000-4000-8000-000000000001';
let yen = 2;
beforeEach(() => {
  yen = 2; mocks.read.mockReset();
  mocks.read.mockImplementation(async (path: string) => {
    if (path === '/me') return { id, email: 'a@example.com' };
    if (path.startsWith('/me/taxonomy')) return [{ id, canonical_id: id, kind: 'CATEGORY', scope: 'SYSTEM', status: 'ACTIVE', name: 'Food', version: 1 }];
    const currency = new URL(path, 'http://x').searchParams.get('currency') ?? 'TWD';
    if (currency === 'USD') throw new ApiError(400, 'ANALYSIS_CURRENCY_INVALID');
    return { period: 'month', scope: 'all', currency, currencies: ['JPY', 'TWD'], currency_counts: [{ currency: 'JPY', count: yen }, { currency: 'TWD', count: 5 }],
      range: { start: '2026-12-01', end: '2026-12-31', days_elapsed: 24, current: true, today: '2026-12-24' }, previous_range: { start: '2026-11-01', end: '2026-11-24' },
      summary: { total: '0', personal: '0', shared: '0', previous_total: '0', count: 0 }, categories: [], places: [], pools: [], deduped_count: 0, days: [],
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
