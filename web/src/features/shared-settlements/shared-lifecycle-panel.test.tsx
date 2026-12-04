import { cleanup, screen, waitFor } from '@testing-library/react';
import { render } from '@/test/render-with-intl';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AppClientError } from '@/shared/api/app-fetch';
import { SharedLifecyclePanel } from './shared-lifecycle-panel';
const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/shared/api/app-fetch', async original => ({ ...await original<object>(), appFetch: mocks.request }));
const a = '10000000-0000-4000-8000-000000000001';
const b = '10000000-0000-4000-8000-000000000002';
const c = '10000000-0000-4000-8000-000000000003';
const space = { id: a, name: '旅行分帳', access: 'PARTICIPANT' as const, mode: 'SHARED_EXPENSES' as const, status: 'ACTIVE' as const,
  currency: 'TWD', timezone: 'Asia/Taipei', opened_on: '2026-01-01', group_id: c, owner_user_id: null, role: 'MANAGER' as const,
  version: 4, first_formal_record_at: '2026-01-01T00:00:00.000Z' };
const participants = [
  { id: a, user_id: a, display_name: '阿明', role: 'MANAGER' as const, effective_from: '2026-01-01', effective_to: null, avatar_class: null },
  { id: b, user_id: b, display_name: '阿美', role: 'PARTICIPANT' as const, effective_from: '2026-01-01', effective_to: null, avatar_class: null },
];
const members = [
  { user_id: a, display_name: '阿明', mimic_id: 'MIMIC-2345-6789', role: 'owner', status: 'active', avatar_class: null },
  { user_id: b, display_name: '阿美', mimic_id: 'MIMIC-ABCD-EFGH', role: 'member', status: 'active', avatar_class: null },
  { user_id: c, display_name: '阿和', mimic_id: 'MIMIC-CDEF-GHJK', role: 'member', status: 'active', avatar_class: null },
];
beforeEach(() => { mocks.request.mockReset().mockResolvedValue({ data: {} }); Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); });
afterEach(cleanup);

it('lets a manager add, delegate and end participants with the current space version', async () => {
  render(<SharedLifecyclePanel space={space} currentUserId={a} participants={participants} members={members} onChanged={vi.fn()} />);
  await userEvent.selectOptions(screen.getByLabelText('加入參與者'), c);
  await userEvent.click(screen.getByRole('button', { name: '加入寶箱' }));
  await waitFor(() => expect(mocks.request).toHaveBeenCalled());
  expect(JSON.parse(mocks.request.mock.calls[0][1].body)).toEqual({ user_id: c, version: 4 });
  expect(screen.getByRole('button', { name: '設為管理者－阿美' })).toBeVisible();
  expect(screen.getByRole('button', { name: '結束參與－阿美' })).toBeVisible();
  expect(screen.getByRole('button', { name: '封存共同分帳寶箱' })).toBeVisible();
});

it('shows each participant portrait with the roster screen-reader text', () => {
  const withClass = [{ ...participants[0], avatar_class: 'bard' as const }, participants[1]];
  const { container } = render(<SharedLifecyclePanel space={space} currentUserId={a} participants={withClass} members={members} onChanged={vi.fn()} />);
  const rows = container.querySelectorAll('.shared-participant-list > li');
  expect(rows).toHaveLength(2);
  const portrait = screen.getByRole('img', { name: '阿明（吟遊詩人）' });
  expect(portrait).toHaveAttribute('data-avatar-slot', 'bard');
  expect(portrait).toHaveAttribute('width', '48');
  expect(rows[0].querySelector('.board-participant')?.firstElementChild).toBe(portrait);
  const empty = rows[1].querySelector('.board-participant > [data-avatar-slot="empty"]');
  expect(empty).toHaveAttribute('aria-hidden', 'true');
  expect(rows[1].querySelector('.board-participant')?.firstElementChild).toBe(empty);
  expect(screen.getByText('阿美（尚未選擇職業）')).toBeInTheDocument();
  expect(rows[1]).toHaveTextContent(/阿美 · 參與者/);
  expect(rows[1].lastElementChild).toContainElement(screen.getByRole('button', { name: '結束參與－阿美' }));
});

it('allows participant self-exit but hides manager and archive controls', () => {
  render(<SharedLifecyclePanel space={{ ...space, role: 'PARTICIPANT' }} currentUserId={b} participants={participants} members={members} onChanged={vi.fn()} />);
  expect(screen.getByRole('button', { name: '離開這個寶箱' })).toBeVisible();
  expect(screen.queryByLabelText('加入參與者')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '封存共同分帳寶箱' })).not.toBeInTheDocument();
});

it('removes every lifecycle write after archive', () => {
  render(<SharedLifecyclePanel space={{ ...space, status: 'ARCHIVED' }} currentUserId={a} participants={participants} members={members} onChanged={vi.fn()} />);
  expect(screen.queryByLabelText('加入參與者')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '離開這個寶箱' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '封存共同分帳寶箱' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '結束參與－阿美' })).not.toBeInTheDocument();
});

it('refreshes authoritative participant state after a stale lifecycle write', async () => {
  const onChanged = vi.fn().mockResolvedValue(undefined);
  mocks.request.mockRejectedValueOnce(new AppClientError(409, 'SPACE_VERSION_CONFLICT'));
  render(<SharedLifecyclePanel space={space} currentUserId={a} participants={participants} members={members} onChanged={onChanged} />);
  await userEvent.click(screen.getByRole('button', { name: '離開這個寶箱' }));
  await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
  expect(screen.getByRole('alert')).toHaveTextContent('寶箱參與者或狀態已變更');
});

it('closes the confirmation dialog after archive succeeds', async () => {
  const view = render(<SharedLifecyclePanel space={space} currentUserId={a} participants={participants} members={members} onChanged={vi.fn()} />);
  await userEvent.click(screen.getByRole('button', { name: '封存共同分帳寶箱' }));
  await userEvent.type(screen.getByLabelText('輸入寶箱名稱確認'), space.name);
  await userEvent.click(screen.getByRole('button', { name: '確認封存' }));
  await waitFor(() => expect(mocks.request).toHaveBeenCalledOnce());
  view.rerender(<SharedLifecyclePanel space={{ ...space, status: 'ARCHIVED' }} currentUserId={a} participants={participants} members={members} onChanged={vi.fn()} />);
  expect(screen.queryByRole('dialog', { name: '封存共同分帳寶箱' })).not.toBeInTheDocument();
});
