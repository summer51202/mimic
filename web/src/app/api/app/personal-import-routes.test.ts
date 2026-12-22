import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authenticatedApi } from '@/shared/api/authenticated-api';
import { hasValidCsrf } from '@/shared/auth/session';
import { GET, POST } from './spaces/[spaceId]/personal-imports/route';
import { POST as PREVIEW } from './spaces/[spaceId]/personal-imports/preview/route';
import { POST as UNDO } from './spaces/[spaceId]/personal-imports/[batchId]/undo/route';
import { GET as AI_STATUS } from './spaces/[spaceId]/personal-imports/ai-status/route';
import { POST as PARSE_TEXT } from './spaces/[spaceId]/personal-imports/parse-text/route';
import { POST as SUGGEST } from './spaces/[spaceId]/personal-imports/suggest-categories/route';
vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/authenticated-api', () => ({ authenticatedApi: vi.fn() }));
vi.mock('@/shared/auth/session', () => ({ hasValidCsrf: vi.fn() }));
const id = '00000000-0000-4000-8000-000000000001';
const batch = '00000000-0000-4000-8000-000000000002';
beforeEach(() => { vi.mocked(authenticatedApi).mockReset().mockResolvedValue({ ok: true }); vi.mocked(hasValidCsrf).mockReturnValue(true); });
describe('personal import BFF boundary', () => {
  it('forwards preview, write, list and undo to the personal-imports API', async () => {
    const params = { params: Promise.resolve({ spaceId: id }) };
    const body = { request_id: id, source: { kind: 'CSV', name: 'a.csv' }, rows: [{ occurred_on: '2026-11-28', title: 'x', amount_minor: '9007199254740993' }] };
    const write = new Request('http://localhost', { method: 'POST', body: JSON.stringify(body) });
    expect((await POST(write, params)).status).toBe(200);
    expect(authenticatedApi).toHaveBeenCalledWith(write, `/spaces/${id}/personal-imports`, { method: 'POST', body });
    const preview = new Request('http://localhost', { method: 'POST', body: JSON.stringify({ rows: [] }) });
    await PREVIEW(preview, params);
    expect(authenticatedApi).toHaveBeenLastCalledWith(preview, `/spaces/${id}/personal-imports/preview`, { method: 'POST', body: { rows: [] } });
    const list = new Request('http://localhost');
    await GET(list, params);
    expect(authenticatedApi).toHaveBeenLastCalledWith(list, `/spaces/${id}/personal-imports`, { method: 'GET' });
    const undo = new Request('http://localhost', { method: 'POST', body: JSON.stringify({ request_id: id }) });
    await UNDO(undo, { params: Promise.resolve({ spaceId: id, batchId: batch }) });
    expect(authenticatedApi).toHaveBeenLastCalledWith(undo, `/spaces/${id}/personal-imports/${batch}/undo`, { method: 'POST', body: { request_id: id } });
  });
  it('forwards the AI routes, with a longer timeout for the two that call the model (import P2)', async () => {
    const params = { params: Promise.resolve({ spaceId: id }) };
    const status = new Request('http://localhost');
    await AI_STATUS(status, params);
    expect(authenticatedApi).toHaveBeenLastCalledWith(status, `/spaces/${id}/personal-imports/ai-status`, { method: 'GET' });
    for (const [route, path] of [[PARSE_TEXT, 'parse-text'], [SUGGEST, 'suggest-categories']] as const) {
      const request = new Request('http://localhost', { method: 'POST', body: JSON.stringify({ request_id: id }) });
      await route(request, params);
      expect(authenticatedApi).toHaveBeenLastCalledWith(request, `/spaces/${id}/personal-imports/${path}`, { method: 'POST', body: { request_id: id }, timeoutMs: 45_000 });
    }
  });
  it('rejects bad ids, query keys and missing CSRF before forwarding', async () => {
    expect((await UNDO(new Request('http://localhost', { method: 'POST', body: '{}' }), { params: Promise.resolve({ spaceId: id, batchId: 'x/y' }) })).status).toBe(400);
    expect((await GET(new Request('http://localhost?month=2026-11'), { params: Promise.resolve({ spaceId: id }) })).status).toBe(400);
    vi.mocked(hasValidCsrf).mockReturnValueOnce(false);
    expect((await POST(new Request('http://localhost', { method: 'POST', body: '{}' }), { params: Promise.resolve({ spaceId: id }) })).status).toBe(403);
    expect(authenticatedApi).not.toHaveBeenCalled();
  });
});
