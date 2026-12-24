import { cleanup, screen, within } from '@testing-library/react';
import { AppClientError } from '@/shared/api/app-fetch';
import { render } from '@/test/render-with-intl';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PersonalPage } from './personal-page';
import type { PersonalPageData } from './personal-queries';
const calls = vi.hoisted(() => ({ request: vi.fn(), push: vi.fn(), refresh: vi.fn() }));
vi.mock('@/shared/api/app-fetch', async original => ({ ...await original<object>(), appFetch: calls.request }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: calls.push, refresh: calls.refresh }), useSearchParams: () => new URLSearchParams('quick=1') }));
beforeEach(() => { calls.request.mockReset(); calls.push.mockReset(); calls.refresh.mockReset(); });
afterEach(cleanup);
it('offers a usable personal box without requiring a group', async () => {
  render(<PersonalPage data={{ spaces: [], selected: null, monthData: null, terms: [], ai: null }} />);
  expect(screen.getByRole('heading', { name: '我的寶箱' })).toBeVisible();
  await userEvent.click(screen.getByRole('button', { name: '新增寶箱' }));
  expect(screen.getByRole('button', { name: '建立個人寶箱' })).toBeVisible();
  expect(screen.queryByText('建立群組')).not.toBeInTheDocument();
  expect(screen.queryByText('本月支出')).not.toBeInTheDocument();
});

it('navigates to a newly created box without refreshing the stale route', async () => {
  const id = '30000000-0000-4000-8000-000000000009';
  calls.request.mockResolvedValue({ data: { id, name: '新生活', access: 'PARTICIPANT', mode: 'PERSONAL_EXPENSES', status: 'ACTIVE',
    currency: 'TWD', timezone: 'Asia/Taipei', opened_on: '2026-09-12', group_id: null, owner_user_id: id,
    role: 'MANAGER', version: 1, first_formal_record_at: null } });
  render(<PersonalPage data={{ spaces: [], selected: null, monthData: null, terms: [], ai: null }} />);
  await userEvent.click(screen.getByRole('button', { name: '新增寶箱' }));
  await userEvent.type(screen.getByLabelText('寶箱名稱'), '新生活');
  await userEvent.click(screen.getByRole('button', { name: '建立個人寶箱' }));
  expect(calls.push).toHaveBeenCalledWith(`/app/personal?space=${id}`);
  expect(calls.refresh).not.toHaveBeenCalled();
});

function pageData(): PersonalPageData {
  const id = '30000000-0000-4000-8000-000000000001';
  const space = { id, name: '日常', access: 'PARTICIPANT' as const, mode: 'PERSONAL_EXPENSES' as const, status: 'ACTIVE' as const,
    currency: 'TWD', timezone: 'Asia/Taipei', opened_on: '2026-01-01', group_id: null, owner_user_id: id,
    role: 'MANAGER' as const, version: 2, first_formal_record_at: '2026-01-15T00:00:00.000Z' };
  const record = { id, space_id: id, title: '舊頁午餐', amount_minor: '125', currency: 'TWD', occurred_on: '2026-01-15', note: null,
    category_id: id, tag_ids: [], version: 1, status: 'ACTIVE' as const, created_by: id, updated_by: id,
    created_at: '2026-01-15T00:00:00.000Z', updated_at: '2026-01-15T00:00:00.000Z',
    entry_type: 'MANUAL' as const, category_name: '午餐' };
  return { spaces: [space], selected: space, terms: [], ai: null, monthData: { space_id: id, mode: 'PERSONAL_EXPENSES', currency: 'TWD', month: '2026-01', space_version: 2,
    view_version: 'a'.repeat(64), spending_minor: '250', categories: [], items: [record], next_cursor: id } };
}
it('opens the personal expense form from quick entry', () => {
  render(<PersonalPage data={pageData()} quick />);
  expect(screen.getByRole('dialog', { name: '記一筆支出' })).toBeVisible();
  expect(screen.queryByText('誰先付款')).not.toBeInTheDocument();
});
it('discards pagination from a different financial version and reloads the first page', async () => {
  const data = pageData();
  const latest = { ...data.monthData!, space_version: 3, view_version: 'b'.repeat(64), spending_minor: '200', next_cursor: null,
    items: [{ ...data.monthData!.items[0], title: '最新午餐', amount_minor: '200', version: 2 }] };
  calls.request.mockImplementation(async (path: string) => ({ data: path.includes('/taxonomy') ? [] : latest }));
  render(<PersonalPage data={data} />);
  await userEvent.click(screen.getByRole('button', { name: '載入更多' }));
  expect(await screen.findByRole('heading', { name: '最新午餐' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: '舊頁午餐' })).not.toBeInTheDocument();
  expect(screen.getByTestId('monthly-spending')).toHaveTextContent('$2');
});

it('distinguishes a shared reference and exposes only private metadata actions', async () => {
  const data = pageData();
  const id = '30000000-0000-4000-8000-000000000002';
  data.monthData!.items.push({ entry_type: 'SHARED_REFERENCE', id, space_id: data.selected!.id,
    source_space_id: '30000000-0000-4000-8000-000000000003', source_expense_id: id,
    owner_user_id: data.selected!.owner_user_id!, amount_minor: '600', currency: 'TWD', occurred_on: '2026-01-14',
    title: '共同晚餐', note: '只有我看得到', category_id: id, category_name: '共同餐飲', tag_ids: [],
    status: 'ACTIVE', version: 2, source_locked: true, created_at: '2026-01-14T00:00:00.000Z',
    updated_at: '2026-01-14T00:00:00.000Z' });
  render(<PersonalPage data={data} />);
  expect(screen.getByText('來自共同分帳')).toBeVisible();
  expect(screen.getByText('原始紀錄已鎖定')).toBeVisible();
  expect(screen.getByText('共同餐飲')).toBeVisible();
  expect(screen.queryByRole('button', { name: '編輯 共同晚餐' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '編輯私人資訊－共同晚餐' }));
  expect(screen.getByRole('dialog', { name: '編輯共同分帳的私人資訊' })).toBeVisible();
  expect(screen.queryByLabelText('金額（TWD）')).not.toBeInTheDocument();
});

it('soft-removes a reference and refreshes authoritative personal consumption', async () => {
  const data = pageData();
  const referenceId = '30000000-0000-4000-8000-000000000002';
  const reference = { entry_type: 'SHARED_REFERENCE' as const, id: referenceId, space_id: data.selected!.id,
    source_space_id: '30000000-0000-4000-8000-000000000003', source_expense_id: referenceId,
    owner_user_id: data.selected!.owner_user_id!, amount_minor: '600', currency: 'TWD', occurred_on: '2026-01-14',
    title: '共同晚餐', note: null, category_id: referenceId, category_name: '共同餐飲', tag_ids: [],
    status: 'ACTIVE' as const, version: 1, source_locked: false, created_at: '2026-01-14T00:00:00.000Z',
    updated_at: '2026-01-14T00:00:00.000Z' };
  data.monthData!.items = [reference];
  const removed = { id: referenceId, personal_space_id: data.selected!.id, source_expense_id: referenceId,
    owner_user_id: data.selected!.owner_user_id!, note: null, tag_ids: [], status: 'REMOVED', version: 2,
    created_at: reference.created_at, updated_at: reference.updated_at };
  const refreshed = { ...data.monthData!, view_version: 'b'.repeat(64), spending_minor: '0', items: [], next_cursor: null };
  calls.request.mockImplementation(async (path: string) => {
    if (path.endsWith(`/personal-references/${referenceId}/remove`)) return { data: { reference: removed, change_minor: '-600' } };
    if (path.includes('/taxonomy')) return { data: [] };
    return { data: refreshed };
  });
  render(<PersonalPage data={data} />);
  await userEvent.click(screen.getByRole('button', { name: '移除帳本連結－共同晚餐' }));
  await userEvent.click(screen.getByRole('button', { name: '確認移除' }));
  expect(await screen.findByTestId('monthly-spending')).toHaveTextContent('$0');
  expect(screen.queryByRole('heading', { name: '共同晚餐' })).not.toBeInTheDocument();
  const body = JSON.parse(calls.request.mock.calls[0][1].body);
  expect(body).toMatchObject({ version: 1 });
  expect(body.request_id).toMatch(/^[0-9a-f-]{36}$/);
});
it('keeps a failed pagination read visibly stale instead of inventing a zero summary', async () => {
  calls.request.mockRejectedValue(new Error('unavailable'));
  render(<PersonalPage data={pageData()} />);
  await userEvent.click(screen.getByRole('button', { name: '載入更多' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('無法載入更多');
  expect(screen.getByTestId('monthly-spending')).toHaveTextContent('$2.50');
});

it('deletes from the edit dialog: Cancel returns to editing and "load latest" appears only after a failed delete (U8, U9)', async () => {
  calls.request.mockRejectedValue(new Error('network'));
  render(<PersonalPage data={pageData()} />);
  expect(screen.queryByRole('button', { name: '刪除 舊頁午餐' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '編輯 舊頁午餐' }));
  await userEvent.click(within(screen.getByRole('dialog', { name: '編輯支出' })).getByRole('button', { name: '刪除' }));
  const dialog = screen.getByRole('dialog', { name: '刪除此筆支出？' });
  expect(within(dialog).getByRole('button', { name: '確認刪除' })).toHaveAttribute('data-emphasis', 'danger');
  expect(within(dialog).queryByRole('button', { name: '重新讀取最新資料' })).not.toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole('button', { name: '取消' }));
  expect(screen.queryByRole('dialog', { name: '刪除此筆支出？' })).not.toBeInTheDocument();
  expect(screen.getByRole('dialog', { name: '編輯支出' })).toBeVisible();
  expect(calls.request.mock.calls.some(([path]) => String(path).endsWith('/delete'))).toBe(false);

  await userEvent.click(within(screen.getByRole('dialog', { name: '編輯支出' })).getByRole('button', { name: '刪除' }));
  await userEvent.click(screen.getByRole('button', { name: '確認刪除' }));
  expect(await within(screen.getByRole('dialog', { name: '刪除此筆支出？' })).findByRole('alert')).toHaveTextContent('刪除尚未確認');
  expect(screen.getByRole('button', { name: '重新讀取最新資料' })).toBeVisible();
});

it('closes the remove-reference dialog with Cancel and offers "load latest" only after a failure (U9)', async () => {
  const data = pageData();
  const referenceId = '30000000-0000-4000-8000-000000000002';
  data.monthData!.items = [{ entry_type: 'SHARED_REFERENCE' as const, id: referenceId, space_id: data.selected!.id,
    source_space_id: '30000000-0000-4000-8000-000000000003', source_expense_id: referenceId,
    owner_user_id: data.selected!.owner_user_id!, amount_minor: '600', currency: 'TWD', occurred_on: '2026-01-14',
    title: '共同晚餐', note: null, category_id: referenceId, category_name: '共同餐飲', tag_ids: [],
    status: 'ACTIVE' as const, version: 1, source_locked: false, created_at: '2026-01-14T00:00:00.000Z',
    updated_at: '2026-01-14T00:00:00.000Z' }];
  calls.request.mockRejectedValue(new AppClientError(409, 'PERSONAL_REFERENCE_VERSION_CONFLICT'));
  render(<PersonalPage data={data} />);
  await userEvent.click(screen.getByRole('button', { name: '移除帳本連結－共同晚餐' }));
  const dialog = screen.getByRole('dialog', { name: '移除這個帳本連結？' });
  expect(within(dialog).queryByRole('button', { name: '重新讀取最新資料' })).not.toBeInTheDocument();
  await userEvent.click(within(dialog).getByRole('button', { name: '取消' }));
  expect(screen.queryByRole('dialog', { name: '移除這個帳本連結？' })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '移除帳本連結－共同晚餐' }));
  await userEvent.click(screen.getByRole('button', { name: '確認移除' }));
  expect(await within(screen.getByRole('dialog', { name: '移除這個帳本連結？' })).findByRole('alert')).toHaveTextContent('移除尚未確認');
  expect(screen.getByRole('button', { name: '重新讀取最新資料' })).toBeVisible();
});

it('opens a manual expense from its whole row and keeps no edit or delete buttons on the row (U8)', async () => {
  render(<PersonalPage data={pageData()} />);
  const open = screen.getByRole('button', { name: '編輯 舊頁午餐' });
  expect(open).toHaveClass('notebook-row__open');
  expect(open.closest('li')).toHaveClass('notebook-row--open');
  expect(screen.queryByRole('button', { name: '刪除 舊頁午餐' })).not.toBeInTheDocument();
  await userEvent.click(open);
  const dialog = screen.getByRole('dialog', { name: '編輯支出' });
  expect(within(dialog).getByLabelText('支出名稱')).toHaveValue('舊頁午餐');
  expect(within(dialog).getByRole('button', { name: '刪除' })).toHaveClass('expense-form__delete');
});

it('keeps shared-reference rows and archived chests unclickable, with their own actions (U8)', async () => {
  const data = pageData();
  const referenceId = '30000000-0000-4000-8000-000000000002';
  data.monthData!.items.push({ entry_type: 'SHARED_REFERENCE' as const, id: referenceId, space_id: data.selected!.id,
    source_space_id: '30000000-0000-4000-8000-000000000003', source_expense_id: referenceId,
    owner_user_id: data.selected!.owner_user_id!, amount_minor: '600', currency: 'TWD', occurred_on: '2026-01-14',
    title: '共同晚餐', note: null, category_id: referenceId, category_name: '共同餐飲', tag_ids: [],
    status: 'ACTIVE' as const, version: 1, source_locked: true, created_at: '2026-01-14T00:00:00.000Z',
    updated_at: '2026-01-14T00:00:00.000Z' });
  const { unmount } = render(<PersonalPage data={data} />);
  const reference = screen.getByRole('heading', { name: '共同晚餐' }).closest('li')!;
  expect(reference).not.toHaveClass('notebook-row--open');
  expect(within(reference).queryByRole('button', { name: /編輯 共同晚餐/ })).not.toBeInTheDocument();
  await userEvent.click(within(reference).getByRole('button', { name: '移除帳本連結－共同晚餐' }));
  expect(screen.getByRole('dialog', { name: '移除這個帳本連結？' })).toBeVisible();
  expect(screen.queryByRole('dialog', { name: '編輯支出' })).not.toBeInTheDocument();
  unmount();

  const archived = pageData();
  archived.selected = { ...archived.selected!, status: 'ARCHIVED' };
  render(<PersonalPage data={archived} />);
  const row = screen.getByRole('heading', { name: '舊頁午餐' }).closest('li')!;
  expect(row).not.toHaveClass('notebook-row--open');
  expect(within(row).getByRole('button', { name: '編輯 舊頁午餐' })).toBeDisabled();
});

it('moves to the previous or next month and stops at the current month (U7)', async () => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-01-20T04:00:00.000Z'));
  try {
    render(<PersonalPage data={pageData()} />);
    expect(screen.getByLabelText('查看月份')).toHaveValue('2026-01');
    await userEvent.click(screen.getByRole('button', { name: '上一月：2025年12月' }));
    expect(calls.push).toHaveBeenLastCalledWith('/app/personal?space=30000000-0000-4000-8000-000000000001&month=2025-12');
    expect(screen.getByRole('button', { name: '下一月：2026年2月' })).toBeDisabled();
  } finally { vi.useRealTimers(); }
  cleanup();
  render(<PersonalPage data={pageData()} />);
  await userEvent.click(screen.getByRole('button', { name: '下一月：2026年2月' }));
  expect(calls.push).toHaveBeenLastCalledWith('/app/personal?space=30000000-0000-4000-8000-000000000001&month=2026-02');
});

it('shows list dates in the reader language with an ISO machine value (U13)', () => {
  render(<PersonalPage data={pageData()} />);
  const time = screen.getByRole('heading', { name: '舊頁午餐' }).closest('li')!.querySelector('time')!;
  expect(time).toHaveAttribute('dateTime', '2026-01-15');
  expect(time).toHaveTextContent(/^支出 · (2026年)?1月15日$/);
});
it('names categories from the interface-language vocabulary, keeping the API name for unknown terms (fix round 4)', () => {
  const data = pageData();
  const id = data.monthData!.items[0].category_id;
  const groupOnly = '30000000-0000-4000-8000-000000000077';
  data.terms = [{ id, canonical_id: id, kind: 'CATEGORY', scope: 'SYSTEM', name: 'Food', status: 'ACTIVE', version: 1 }];
  data.monthData!.categories = [{ category_id: id, category_name: '飲食', spending_minor: '125' },
    { category_id: groupOnly, category_name: '團購', spending_minor: '125' }];
  render(<PersonalPage data={data} />);
  const breakdown = document.querySelector<HTMLElement>('.personal-breakdown')!;
  expect(within(breakdown).getByText('Food')).toBeVisible();
  expect(within(breakdown).getByText('團購')).toBeVisible();
  expect(screen.queryByText('飲食')).not.toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '舊頁午餐' }).parentElement).toHaveTextContent('Food');
});

it('opens the record a link names, drops the parameter, and ends on its row', async () => {
  const data = pageData();
  const id = data.monthData!.items[0].id;
  window.history.replaceState(null, '', `/app/personal?space=${id}&month=2026-01&expense=${id}`);
  render(<PersonalPage data={data} expense={id} />);
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByDisplayValue('舊頁午餐')).toBeVisible();
  expect(window.location.search).toBe(`?space=${id}&month=2026-01`);
  await userEvent.click(within(dialog).getByRole('button', { name: /關閉/ }));
  await vi.waitFor(() => expect(document.activeElement).toHaveAccessibleName(/舊頁午餐/));
  window.history.replaceState(null, '', '/');
});

it('finds the row in an archived chest, and says so when the linked record is gone', async () => {
  const data = pageData();
  const id = data.monthData!.items[0].id;
  data.selected = { ...data.selected!, status: 'ARCHIVED' } as typeof data.selected;
  Element.prototype.scrollIntoView = vi.fn();
  const view = render(<PersonalPage data={data} expense={id} />);
  expect(screen.queryByRole('dialog', { name: /支出/ })).not.toBeInTheDocument();
  expect(document.activeElement).toBe(document.getElementById(`expense-${id}`));
  view.unmount();
  render(<PersonalPage data={pageData()} expense="30000000-0000-4000-8000-000000000008" />);
  expect(await screen.findByText('找不到這筆帳目，可能已經刪除。')).toBeVisible();
  window.history.replaceState(null, '', '/');
});
