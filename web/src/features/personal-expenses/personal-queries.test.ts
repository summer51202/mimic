import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPersonalPage } from './personal-queries';
vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock('@/shared/api/authenticated-server-api', () => ({ authenticatedServerApi: mocks.read }));
vi.mock('@/shared/i18n/taxonomy-locale', () => ({ taxonomyLocaleParam: async () => '&locale=en' }));
describe('loadPersonalPage', () => {
  beforeEach(() => { mocks.read.mockReset(); });
  it('loads an empty owner list without requesting a group or invented zero total', async () => {
    mocks.read.mockResolvedValue([]);
    expect(await loadPersonalPage({})).toMatchObject({ spaces: [], selected: null, monthData: null });
    expect(mocks.read).toHaveBeenCalledTimes(1);
    expect(mocks.read).toHaveBeenCalledWith('/me/spaces', { method: 'GET' });
  });
  it('propagates a failed read rather than returning empty data', async () => {
    mocks.read.mockRejectedValue(new Error('unavailable'));
    await expect(loadPersonalPage({})).rejects.toThrow('unavailable');
  });
  it('reads whether AI can be used, and keeps the page without it when that read fails', async () => {
    const id = '30000000-0000-4000-8000-000000000001';
    const space = { id, name: '日常', access: 'PARTICIPANT', mode: 'PERSONAL_EXPENSES', status: 'ACTIVE', currency: 'TWD', timezone: 'Asia/Taipei', opened_on: '2026-01-01',
      group_id: null, owner_user_id: id, role: 'MANAGER', version: 1, first_formal_record_at: null };
    const month = { space_id: id, mode: 'PERSONAL_EXPENSES', currency: 'TWD', month: '2026-01', space_version: 1, view_version: 'a'.repeat(64), spending_minor: '0', categories: [], items: [], next_cursor: null };
    const answer = (status: () => unknown) => mocks.read.mockImplementation(async (path: string) => path === '/me/spaces' ? [space]
      : path.includes('/personal-expenses') ? month : path.endsWith('/ai-status') ? status() : []);
    answer(() => ({ available: true, used: 4, limit: 20 }));
    expect((await loadPersonalPage({})).ai).toEqual({ available: true, used: 4, limit: 20 });
    answer(() => { throw new Error('down'); });
    expect((await loadPersonalPage({})).ai).toMatchObject({ available: false });
  });
  it('reads on until a linked record is there, and keeps the first page when it is not', async () => {
    const uuid = (n: number) => `30000000-0000-4000-8000-00000000000${n}`;
    const space = { id: uuid(1), name: '日常', access: 'PARTICIPANT', mode: 'PERSONAL_EXPENSES', status: 'ACTIVE', currency: 'TWD', timezone: 'Asia/Taipei', opened_on: '2026-01-01',
      group_id: null, owner_user_id: uuid(1), role: 'MANAGER', version: 1, first_formal_record_at: null };
    const record = (n: number) => ({ id: uuid(n), space_id: uuid(1), title: `#${n}`, amount_minor: '100', currency: 'TWD', occurred_on: '2026-01-15', note: null,
      category_id: uuid(1), tag_ids: [], version: 1, status: 'ACTIVE', created_by: uuid(1), updated_by: uuid(1),
      created_at: '2026-01-15T00:00:00.000Z', updated_at: '2026-01-15T00:00:00.000Z', entry_type: 'MANUAL', category_name: '午餐' });
    const page = (n: number, next: number | null) => ({ space_id: uuid(1), mode: 'PERSONAL_EXPENSES', currency: 'TWD', month: '2026-01', space_version: 1,
      view_version: 'a'.repeat(64), spending_minor: '300', categories: [], items: [record(n)], next_cursor: next && uuid(next) });
    mocks.read.mockImplementation(async (path: string) => path === '/me/spaces' ? [space] : path.includes('/personal-expenses')
      ? path.includes(`cursor=${uuid(2)}`) ? page(3, 3) : path.includes(`cursor=${uuid(3)}`) ? page(4, null) : page(2, 2)
      : path.endsWith('/ai-status') ? { available: false, used: 0, limit: 20 } : []);
    const ids = async (expense?: string) => (await loadPersonalPage({ month: '2026-01', expense })).monthData?.items.map(item => item.id);
    expect(await ids()).toEqual([uuid(2)]);
    expect(await ids(uuid(3))).toEqual([uuid(2), uuid(3)]);
    expect(await ids(uuid(9))).toEqual([uuid(2)]);
  });
});
