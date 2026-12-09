import { afterEach, describe, expect, it, vi } from 'vitest';
import { appFetch } from '@/shared/api/app-fetch';
import { loadContextCards } from './load-context-cards';

vi.mock('@/shared/api/app-fetch', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/app-fetch')>()),
  appFetch: vi.fn(),
}));
const appFetchMock = vi.mocked(appFetch);
afterEach(() => appFetchMock.mockReset());

const home = { generated_at: '2026-12-09T04:00:00.000Z', context: { kind: 'PERSONAL' }, task_count: 0, cards: [] };

describe('loadContextCards', () => {
  it('reads the personal context and a group through the /home BFF route and returns the cards', async () => {
    appFetchMock.mockResolvedValue({ data: home });
    await expect(loadContextCards(null)).resolves.toEqual([]);
    const group = '10000000-0000-4000-8000-000000000002';
    await loadContextCards(group);
    expect(appFetchMock.mock.calls).toEqual([
      ['/api/app/home', { method: 'GET' }],
      [`/api/app/home?group_id=${group}`, { method: 'GET' }],
    ]);
  });

  it('rejects a body that is not a Home projection', async () => {
    appFetchMock.mockResolvedValue({ cards: [] });
    await expect(loadContextCards(null)).rejects.toThrow();
  });
});
