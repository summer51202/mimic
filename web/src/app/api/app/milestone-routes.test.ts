import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextResponse } from 'next/server';
import { forwardAppRoute } from '@/shared/api/app-route';
import { GET as getLog } from './me/milestones/route';
import { GET as getPending } from './me/milestones/pending/route';
import { POST as postCelebrated } from './me/milestones/celebrated/route';

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/app-route', () => ({ forwardAppRoute: vi.fn() }));
const forward = vi.mocked(forwardAppRoute);
const id = '00000000-0000-4000-8000-000000000001';

beforeEach(() => forward.mockReset());

describe('milestone BFF routes', () => {
  it('forwards the adventure log with an optional UUID cursor only', async () => {
    const response = NextResponse.json({ data: {} });
    forward.mockResolvedValue(response);
    const first = new Request('http://localhost/api/app/me/milestones');
    expect(await getLog(first)).toBe(response);
    expect(forward).toHaveBeenLastCalledWith(first, '/me/milestones', { body: 'none' });
    const next = new Request(`http://localhost/api/app/me/milestones?cursor=${id}`);
    await getLog(next);
    expect(forward).toHaveBeenLastCalledWith(next, `/me/milestones?cursor=${id}`, { body: 'none' });
  });

  it('rejects malformed, repeated or unknown log parameters before forwarding', async () => {
    for (const query of ['cursor=nope', `cursor=${id}&cursor=${id}`, 'limit=5', `cursor=${id}&user_id=${id}`]) {
      expect((await getLog(new Request(`http://localhost/api/app/me/milestones?${query}`))).status).toBe(400);
    }
    expect((await getPending(new Request('http://localhost/api/app/me/milestones/pending?user_id=x'))).status).toBe(400);
    expect(forward).not.toHaveBeenCalled();
  });

  it('forwards pending reads and celebrated writes for the signed-in user', async () => {
    forward.mockResolvedValue(NextResponse.json({ data: {} }));
    const pending = new Request('http://localhost/api/app/me/milestones/pending');
    await getPending(pending);
    expect(forward).toHaveBeenLastCalledWith(pending, '/me/milestones/pending', { body: 'none' });
    const celebrated = new Request('http://localhost/api/app/me/milestones/celebrated', { method: 'POST', body: JSON.stringify({ ids: [id] }) });
    await postCelebrated(celebrated);
    expect(forward).toHaveBeenLastCalledWith(celebrated, '/me/milestones/celebrated', { body: 'json' });
  });
});
