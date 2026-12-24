import { render } from "@/test/render-with-intl";
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SharedWorkspaceData } from './shared-queries';
import { SharedWorkspace } from './shared-workspace';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }), useSearchParams: () => new URLSearchParams('quick=1') }));
vi.mock('../taxonomy/taxonomy-picker', () => ({ TaxonomyPicker: () => <span>類別與標籤</span> }));
const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/shared/api/app-fetch', async original => ({ ...await original<object>(), appFetch: mocks.request }));
const a = '10000000-0000-4000-8000-000000000001';
const b = '10000000-0000-4000-8000-000000000002';
const groupId = '10000000-0000-4000-8000-000000000003';
function data(role: 'MANAGER' | 'PARTICIPANT' = 'MANAGER'): SharedWorkspaceData {
  const space = { id: a, name: '旅行分帳', access: 'PARTICIPANT' as const, mode: 'SHARED_EXPENSES' as const, status: 'ACTIVE' as const,
    currency: 'TWD', timezone: 'Asia/Taipei', opened_on: '2026-01-01', group_id: groupId, owner_user_id: null, role, version: 2, first_formal_record_at: '2026-01-02T00:00:00.000Z' };
  const expense = { id: b, space_id: a, amount_minor: '1000', currency: 'TWD', occurred_on: '2026-01-02', title: '住宿', note: null,
    category_id: a, tag_ids: [], status: 'ACTIVE' as const, version: 1, created_by: b, updated_by: b,
    created_at: '2026-01-02T00:00:00.000Z', updated_at: '2026-01-02T00:00:00.000Z',
    payers: [{ user_id: a, amount_minor: '1000' }], allocations: [{ user_id: a, amount_minor: '400' }, { user_id: b, amount_minor: '600' }] };
  return { space,
    group: { id: groupId, name: '旅伴', group_type: 'GROUP', default_currency: 'TWD', status: 'ACTIVE', role: 'member', current_user_id: a },
    members: [], terms: [], participants: [
      { id: a, user_id: a, display_name: '阿明', role: 'MANAGER', effective_from: '2026-01-01', effective_to: null, avatar_class: null },
      { id: b, user_id: b, display_name: '阿美', role: 'PARTICIPANT', effective_from: '2026-01-01', effective_to: null, avatar_class: null },
    ], expenses: { space_id: a, space_version: 2, items: [expense], next_cursor: null },
    summary: { space_id: a, mode: 'SHARED_EXPENSES', currency: 'TWD', space_version: 2, spending_minor: '1000',
      positions: [{ user_id: a, amount_minor: '600' }, { user_id: b, amount_minor: '-600' }] },
    batches: { items: [], next_cursor: null }, corrections: { items: [], next_cursor: null },
    personalSpaces: [{ id: groupId, name: '我的日常', access: 'PARTICIPANT', mode: 'PERSONAL_EXPENSES', status: 'ACTIVE',
      currency: 'TWD', timezone: 'Asia/Taipei', opened_on: '2026-01-01', group_id: null, owner_user_id: a,
      role: 'MANAGER', version: 1, first_formal_record_at: null }],
    personalTags: [], ai: null };
}
beforeEach(() => { mocks.request.mockReset(); });
afterEach(cleanup);

it('opens payer and allocation fields from quick entry', () => {
  render(<SharedWorkspace initial={data()} quick />);
  expect(screen.getByRole('dialog', { name: '新增共同支出' })).toBeVisible();
  expect(screen.getByText('誰先付款')).toBeVisible();
  expect(screen.getByText('如何分攤')).toBeVisible();
});

it('explains exact positions and leaves recording to the floating button', () => {
  render(<SharedWorkspace initial={data()} />);
  expect(screen.getByTestId('shared-spending')).toHaveTextContent('$10');
  expect(screen.getByText(/阿明.*應收/)).toHaveTextContent('$6');
  expect(screen.getByText(/阿美.*應付/)).toHaveTextContent('$6');
  expect(screen.queryByRole('button', { name: '新增共同支出' })).not.toBeInTheDocument();
});

it('lets a manager edit any expense but hides another creator edit from a participant', () => {
  const view = render(<SharedWorkspace initial={data('MANAGER')} />);
  expect(screen.getByRole('button', { name: '編輯 住宿' })).toBeVisible();
  view.unmount();
  render(<SharedWorkspace initial={data('PARTICIPANT')} />);
  expect(screen.queryByRole('button', { name: '編輯 住宿' })).not.toBeInTheDocument();
});

it('lets an allocated participant open the private reference flow without manager privilege', async () => {
  render(<SharedWorkspace initial={data('PARTICIPANT')} />);
  const trigger = screen.getByRole('button', { name: '加入我的帳本－住宿' });
  trigger.focus();
  await userEvent.click(trigger);
  const dialog = screen.getByRole('dialog', { name: '加入我的帳本' });
  expect(dialog).toBeVisible();
  expect(screen.getByRole('combobox', { name: '加入到' })).toHaveValue(groupId);
  await userEvent.click(within(dialog).getByRole('button', { name: '關閉' }));
  expect(trigger).toHaveFocus();
});

it('does not offer a reference for an absent or zero current-user allocation', () => {
  const initial = data();
  initial.expenses.items[0].allocations = [{ user_id: b, amount_minor: '1000' }];
  render(<SharedWorkspace initial={initial} />);
  expect(screen.queryByRole('button', { name: '加入我的帳本－住宿' })).not.toBeInTheDocument();
});

it('shows an actionable empty state without a fabricated balance', () => {
  const empty = data(); empty.expenses.items = []; empty.summary.spending_minor = '0'; empty.summary.positions = empty.summary.positions.map(row => ({ ...row, amount_minor: '0' }));
  render(<SharedWorkspace initial={empty} />);
  expect(screen.getByText(/還沒有共同支出/)).toBeVisible();
  expect(screen.queryByText('帳戶餘額')).not.toBeInTheDocument();
});

it('integrates manager settlement controls with the authoritative workspace version', () => {
  render(<SharedWorkspace initial={data()} />);
  expect(screen.getByRole('heading', { name: '結算' })).toBeVisible();
  expect(screen.getByRole('button', { name: '開始結算' })).toBeVisible();
});

it('integrates settled lifecycle controls while the space remains active', () => {
  render(<SharedWorkspace initial={data()} />);
  expect(screen.getByRole('heading', { name: '參與者與封存' })).toBeVisible();
  expect(screen.getByRole('button', { name: '封存共同分帳寶箱' })).toBeVisible();
});

it('labels an archived shared box and removes every financial write action', () => {
  const archived = data(); archived.space = { ...archived.space, status: 'ARCHIVED' };
  render(<SharedWorkspace initial={archived} />);
  expect(screen.getByText('已封存 · 唯讀')).toBeVisible();
  expect(screen.queryByRole('button', { name: '新增共同支出' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '編輯 住宿' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '刪除 住宿' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '開始結算' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '加入我的帳本－住宿' })).toBeVisible();
});

it('discards a paged read from a stale space version and refreshes authoritative first pages', async () => {
  const initial = data(); initial.expenses.next_cursor = b;
  const latestExpense = { ...initial.expenses.items[0], id: groupId, title: '最新住宿', version: 2 };
  mocks.request.mockImplementation(async (path: string) => {
    if (path.includes(`cursor=${b}`)) return { data: { ...initial.expenses, space_version: 3, items: [], next_cursor: null } };
    if (path === `/api/app/spaces/${a}`) return { data: { ...initial.space, version: 3 } };
    if (path.endsWith('/participants')) return { data: initial.participants };
    if (path.endsWith('/shared-expenses')) return { data: { ...initial.expenses, space_version: 3, items: [latestExpense], next_cursor: null } };
    if (path.endsWith('/summary')) return { data: { ...initial.summary, space_version: 3 } };
    if (path.endsWith('/shared-settlements') || path.endsWith('/shared-corrections')) return { data: { items: [], next_cursor: null } };
    throw new Error(path);
  });
  render(<SharedWorkspace initial={initial} />);
  await userEvent.click(screen.getByRole('button', { name: '載入更多共同支出' }));
  expect(await screen.findByRole('heading', { name: '最新住宿' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: '住宿' })).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('已重新載入');
});

it('deletes from the edit dialog: Cancel returns to editing and "load latest" appears only after a failed delete (U8, U9)', async () => {
  mocks.request.mockRejectedValue(new Error('network'));
  render(<SharedWorkspace initial={data()} />);
  expect(screen.queryByRole('button', { name: '刪除 住宿' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '編輯 住宿' }));
  await userEvent.click(within(screen.getByRole('dialog', { name: '編輯共同支出' })).getByRole('button', { name: '刪除' }));
  const dialog = screen.getByRole('dialog', { name: '刪除此筆共同支出？' });
  expect(within(dialog).getByRole('button', { name: '確認刪除' })).toHaveAttribute('data-emphasis', 'danger');
  expect(within(dialog).queryByRole('button', { name: '重新讀取最新資料' })).not.toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole('button', { name: '取消' }));
  expect(screen.queryByRole('dialog', { name: '刪除此筆共同支出？' })).not.toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: '編輯共同支出' })).toBeVisible();
  expect(mocks.request.mock.calls.some(([path]) => String(path).endsWith('/delete'))).toBe(false);
  await userEvent.click(within(screen.getByRole('dialog', { name: '編輯共同支出' })).getByRole('button', { name: '刪除' }));
  await userEvent.click(screen.getByRole('button', { name: '確認刪除' }));
  expect(await within(screen.getByRole('dialog', { name: '刪除此筆共同支出？' })).findByRole('alert')).toHaveTextContent('還沒確認是否刪除成功');
  expect(screen.getByRole('button', { name: '重新讀取最新資料' })).toBeVisible();
});

it('reopens an equal-split expense as "split equally" when editing (U2)', async () => {
  const initial = data();
  initial.expenses.items[0] = { ...initial.expenses.items[0], allocations: [{ user_id: a, amount_minor: '500' }, { user_id: b, amount_minor: '500' }] };
  render(<SharedWorkspace initial={initial} />);
  await userEvent.click(screen.getByRole('button', { name: '編輯 住宿' }));
  expect(within(screen.getByRole('dialog', { name: '編輯共同支出' })).getByLabelText('分攤方式')).toHaveValue('EQUAL');
});

it('links the group name under the title back to the group', () => {
  render(<SharedWorkspace initial={data()} />);
  expect(screen.getByRole('link', { name: '旅伴' })).toHaveAttribute('href', `/app/groups/${groupId}`);
});

it('opens an editable expense from its row; "add to my ledger" on the row does not open editing (U8)', async () => {
  render(<SharedWorkspace initial={data()} />);
  const open = screen.getByRole('button', { name: '編輯 住宿' });
  expect(open.closest('li')).toHaveClass('notebook-row--open');
  await userEvent.click(screen.getByRole('button', { name: /加入我的帳本/ }));
  expect(screen.getByRole('dialog', { name: '加入我的帳本' })).toBeVisible();
  expect(screen.queryByRole('dialog', { name: '編輯共同支出' })).not.toBeInTheDocument();
});

it('leaves rows the reader cannot edit unclickable (U8)', () => {
  render(<SharedWorkspace initial={data('PARTICIPANT')} />);
  const row = screen.getByRole('heading', { name: '住宿' }).closest('li')!;
  expect(row).not.toHaveClass('notebook-row--open');
  expect(screen.queryByRole('button', { name: '編輯 住宿' })).not.toBeInTheDocument();
  expect(within(row).getByRole('button', { name: /加入我的帳本/ })).toBeVisible();
});

it('lands a settlement task on its transfer, and says when the task is already done (U3)', async () => {
  Element.prototype.scrollIntoView = vi.fn();
  const transferId = '10000000-0000-4000-8000-000000000009';
  const initial = data();
  initial.batches.items = [{ id: groupId, space_id: a, period_start: '2026-01-01', period_end: '2026-01-31', status: 'PENDING', version: 1,
    created_by: a, created_at: '2026-02-01T00:00:00.000Z', completed_at: null, canceled_at: null,
    transfers: [{ id: transferId, from_user_id: b, to_user_id: a, amount_minor: '600', status: 'SENT', version: 2,
      sent_at: '2026-02-01T00:00:00.000Z', sent_by: b, received_at: null, received_by: null }] }] as typeof initial.batches.items;
  const { unmount } = render(<SharedWorkspace initial={initial} task={`SHARED_TRANSFER_RECEIVE:${transferId}`} />);
  const receive = screen.getByRole('button', { name: '確認已收款' });
  await vi.waitFor(() => expect(receive).toHaveFocus());
  expect(receive.closest('li')).toHaveAttribute('data-task-highlight');
  unmount();
  render(<SharedWorkspace initial={initial} task={`SHARED_TRANSFER_SEND:${transferId}`} />);
  expect(await screen.findByText('這項任務已經處理好了。')).toBeVisible();
});

it('lands a link from the analysis page on the expense, or says it is gone', async () => {
  Element.prototype.scrollIntoView = vi.fn();
  const view = render(<SharedWorkspace initial={data()} task={`SHARED_EXPENSE:${b}`} />);
  await vi.waitFor(() => expect(screen.getByRole('button', { name: '編輯 住宿' })).toHaveFocus());
  view.unmount();
  render(<SharedWorkspace initial={data()} task={`SHARED_EXPENSE:${groupId}`} />);
  expect(await screen.findByText('找不到這筆帳目，可能已經刪除。')).toBeVisible();
});
