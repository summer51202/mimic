import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppClientError } from '@/shared/api/app-fetch';
import { saveExpenseDraft } from '@/shared/drafts/expense-draft';
import { render } from '@/test/render-with-intl';
import type { SharedWorkspaceData } from './shared-queries';
import { SharedWorkspace } from './shared-workspace';

const calls = vi.hoisted(() => ({ request: vi.fn(), router: { push: vi.fn(), replace: vi.fn() } }));
vi.mock('@/shared/api/app-fetch', async original => ({ ...await original<object>(), appFetch: calls.request }));
vi.mock('next/navigation', () => ({ useRouter: () => calls.router, useSearchParams: () => new URLSearchParams('quick=1') }));
vi.mock('../taxonomy/taxonomy-picker', () => ({ TaxonomyPicker: ({ categoryId }: { categoryId: string }) => <span data-testid="picked">{categoryId}</span> }));
const space = '10000000-0000-4000-8000-000000000009';
const me = '10000000-0000-4000-8000-000000000001';
const ming = '10000000-0000-4000-8000-000000000002';
const newer = '10000000-0000-4000-8000-000000000003';
const food = '20000000-0000-4000-8000-000000000001';
const day = (back = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(new Date(Date.now() - back * 86_400_000));
const online = (value: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, value });
function data(ai: SharedWorkspaceData['ai'] = { available: true, used: 2, limit: 20 }): SharedWorkspaceData {
  const person = (id: string, name: string, from = '2026-01-01') => ({ id, user_id: id, display_name: name, role: 'PARTICIPANT' as const, effective_from: from, effective_to: null, avatar_class: null });
  return { ai, space: { id: space, name: '旅行分帳', access: 'PARTICIPANT', mode: 'SHARED_EXPENSES', status: 'ACTIVE', currency: 'TWD', timezone: 'Asia/Taipei',
    opened_on: '2026-01-01', group_id: me, owner_user_id: null, role: 'MANAGER', version: 2, first_formal_record_at: null },
    group: { id: me, name: '旅伴', group_type: 'GROUP', default_currency: 'TWD', status: 'ACTIVE', role: 'member', current_user_id: me },
    members: [], terms: [], participants: [person(me, '阿明'), person(ming, '王小明'), person(newer, '阿新', day())],
    expenses: { space_id: space, space_version: 2, next_cursor: null, items: [{ id: ming, space_id: space, amount_minor: '1000', currency: 'TWD', occurred_on: '2026-01-02', title: '住宿', note: null,
      category_id: food, tag_ids: [], status: 'ACTIVE', version: 1, created_by: me, updated_by: me, created_at: '2026-01-02T00:00:00.000Z', updated_at: '2026-01-02T00:00:00.000Z',
      payers: [{ user_id: me, amount_minor: '1000' }], allocations: [{ user_id: me, amount_minor: '1000' }] }] },
    summary: { space_id: space, mode: 'SHARED_EXPENSES', currency: 'TWD', space_version: 2, spending_minor: '1000', positions: [] },
    batches: { items: [], next_cursor: null }, corrections: { items: [], next_cursor: null }, personalSpaces: [], personalTags: [] };
}
const entry = { title: '晚餐', occurred_on: day(1), amount_minor: '90000', amount_parts_minor: ['90000'], category_id: food, category_source: 'AI', flags: [] as string[] };
const answer = (over: object = {}, payer: object | null = { status: 'DEFAULT_ME', user_id: me, text: null }) =>
  calls.request.mockResolvedValue({ data: { usage: { used: 3, limit: 20 }, entry_count: 1, entry: { ...entry, ...over }, payer } });
const several = (count: number) => calls.request.mockResolvedValue({ data: { usage: { used: 3, limit: 20 }, entry_count: count, entry: null, payer: null } });
const parses = () => calls.request.mock.calls.filter(([path]) => String(path).endsWith('/parse-text'));
const textButton = () => screen.getByRole('button', { name: /^用一段話/ });
const box = () => screen.getByRole('textbox', { name: /花了什麼/ });
const organize = () => userEvent.click(screen.getByRole('button', { name: '整理' }));
async function write(sentence = '昨天晚餐 900') {
  render(<SharedWorkspace initial={data()} quick />);
  await userEvent.click(textButton());
  await userEvent.type(box(), sentence);
  await userEvent.click(screen.getByRole('button', { name: '我知道了' }));
}

describe('recording a shared expense by sentence', () => {
  beforeEach(() => { calls.request.mockReset(); window.localStorage.clear(); online(true); });
  afterEach(() => { cleanup(); online(true); });

  it('is offered for a new expense only, and only when AI is available', async () => {
    const { unmount } = render(<SharedWorkspace initial={data({ available: false, used: 0, limit: 20 })} quick />);
    expect(screen.queryByRole('button', { name: '填表格' })).not.toBeInTheDocument();
    unmount();
    render(<SharedWorkspace initial={data()} />);
    await userEvent.click(screen.getByRole('button', { name: '編輯 住宿' }));
    expect(screen.queryByRole('button', { name: '填表格' })).not.toBeInTheDocument();
  });

  it('remembers the choice and the badge apart from the personal chest', async () => {
    window.localStorage.setItem('mimic.expenseEntryMode', 'text'); window.localStorage.setItem('mimic.expenseTextSeen', '1');
    const { unmount } = render(<SharedWorkspace initial={data()} quick />);
    expect(screen.getByRole('button', { name: '填表格' })).toHaveAttribute('aria-pressed', 'true');
    expect(textButton()).toHaveTextContent('新');
    window.localStorage.setItem('mimic.expenseEntryMode', 'form');
    await userEvent.click(textButton());
    unmount();
    render(<SharedWorkspace initial={data()} quick />);
    expect(textButton()).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem('mimic.expenseEntryMode')).toBe('form');
  });

  it('fills the form, keeps the default split of that day and saves the usual way', async () => {
    await write(); answer({ flags: ['DATE_ASSUMED'] }, { status: 'MATCHED', user_id: ming, text: '小明' }); await organize();
    expect(await screen.findByLabelText('支出名稱')).toHaveValue('晚餐');
    expect(screen.getByText('已照你寫的填好，請檢查後再儲存。').parentElement).toHaveFocus();
    expect(screen.getByText(/^日期請確認/)).toBeVisible();
    expect(screen.getByText('付款人：王小明（照你寫的）')).toBeVisible();
    expect(screen.getByTestId('picked')).toHaveTextContent(food);
    expect(screen.getByRole('checkbox', { name: /王小明.*付款|付款.*王小明/ })).toBeChecked();
    expect(JSON.parse(parses()[0][1].body)).toMatchObject({ text: '昨天晚餐 900', locale: 'zh-TW' });
    expect(parses()[0][0]).toBe(`/api/app/spaces/${space}/shared-expenses/parse-text`);
    calls.request.mockReset(); calls.request.mockRejectedValue(new Error('network'));
    await userEvent.click(screen.getByRole('button', { name: '確認記帳' }));
    await waitFor(() => expect(calls.request).toHaveBeenCalled());
    expect(calls.request.mock.calls[0][0]).toBe(`/api/app/spaces/${space}/shared-expenses`);
    // 阿新 joined today, so yesterday's dinner is split between the other two.
    expect(JSON.parse(calls.request.mock.calls[0][1].body)).toMatchObject({ title: '晚餐', amount_minor: '90000', occurred_on: day(1), category_id: food,
      payers: [{ user_id: ming, amount_minor: '90000' }], allocations: [{ user_id: me, amount_minor: '45000' }, { user_id: ming, amount_minor: '45000' }] });
  });

  it.each([
    ['NOT_FOUND', '小華', '找不到「小華」這位成員，付款人先填你'], ['AMBIGUOUS', '小明', '有好幾位成員符合「小明」，付款人先填你'],
  ])('explains a payer that was not found (%s)', async (status, text, message) => {
    await write(); answer({}, { status, user_id: me, text }); await organize();
    expect(await screen.findByText(message)).toBeVisible();
  });

  it('leaves an amount in another currency to the reader', async () => {
    await write('昨天晚餐 50 美金'); answer({ amount_minor: '5000', amount_parts_minor: ['5000'], flags: ['CURRENCY_MISMATCH'] }); await organize();
    expect(await screen.findByText('幣別和寶箱不同')).toBeVisible();
    expect(screen.getByLabelText('支出名稱')).toHaveValue('晚餐');
    expect(screen.getByLabelText(/^金額|^總金額/)).toHaveValue('');
  });

  it('stays on the sentence for several, none or a refund', async () => {
    await write(); several(3); await organize();
    expect(await screen.findByText('一次只能記一筆，請分開寫（這段有 3 筆）')).toBeVisible();
    expect(box()).toHaveValue('昨天晚餐 900');
    await userEvent.type(box(), '。'); several(0); await organize();
    expect(await screen.findByText(/^沒有找到可以記的帳目/)).toBeVisible();
    await userEvent.type(box(), '。'); answer({ amount_minor: null, flags: ['REFUND_OR_INCOME'] }); await organize();
    expect(await screen.findByText('共同分帳只記支出')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: '填表格' }));
    expect(screen.getByLabelText('支出名稱')).toHaveValue('');
  });

  it('keeps the request id after a failure and is off while offline', async () => {
    await write(); calls.request.mockRejectedValue(new AppClientError(503, 'LLM_UNAVAILABLE')); await organize();
    expect(await screen.findByRole('alert')).toHaveTextContent('AI 服務暫時不能用');
    calls.request.mockRejectedValue(new AppClientError(409, 'SPACE_ARCHIVED')); await organize();
    expect(await screen.findByText('已封存 · 唯讀')).toBeVisible();
    const ids = parses().map(call => JSON.parse(call[1].body).request_id);
    expect(ids[0]).toBe(ids[1]);
    act(() => { online(false); window.dispatchEvent(new Event('offline')); });
    expect(screen.getByRole('button', { name: '整理' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: '填表格' }));
    expect(textButton()).toBeDisabled();
    expect(textButton()).toHaveAccessibleDescription('目前離線，連上網路後才能使用 AI。');
  });

  it('asks about an unsent draft before a sentence can replace it', async () => {
    saveExpenseDraft({ actorUserId: me, groupId: me, spaceId: space, mode: 'SHARED_EXPENSES', operation: 'CREATE', resourceId: null, spaceVersion: 2, recordVersion: null, writable: true },
      { title: '沒送出的晚餐', amount: '90', occurred_on: '2026-01-15', note: '', category_id: '', tag_ids: [], payer_ids: [me], payer_values: {}, allocation_mode: 'EQUAL', allocation_ids: [me, ming], allocation_values: {} });
    await write();
    expect(screen.getByRole('button', { name: '整理' })).toBeDisabled();
    const [review] = screen.getAllByRole('button').filter(button => button.closest('.draft-recovery') && button.closest('form:not([hidden])'));
    await userEvent.click(review);
    expect(screen.getByLabelText('支出名稱')).toHaveValue('沒送出的晚餐');
  });
});
