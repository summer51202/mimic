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
});
