import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppClientError } from '@/shared/api/app-fetch';
import { saveExpenseDraft } from '@/shared/drafts/expense-draft';
import { render } from '@/test/render-with-intl';
import { loadDraft, saveDraft } from '../personal-import/import-storage';
import { PersonalPage } from './personal-page';
import type { PersonalPageData } from './personal-queries';

const calls = vi.hoisted(() => ({ request: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock('@/shared/api/app-fetch', async original => ({ ...await original<object>(), appFetch: calls.request }));
vi.mock('next/navigation', () => ({ useRouter: () => router, useSearchParams: () => new URLSearchParams('quick=1') }));
vi.mock('../taxonomy/taxonomy-picker', () => ({ TaxonomyPicker: ({ categoryId, tagIds }: { categoryId: string; tagIds: string[] }) => <span data-testid="picked">{[categoryId, ...tagIds].join('|')}</span> }));
const router = { push: calls.push, replace: calls.replace };
const id = '30000000-0000-4000-8000-000000000001';
const other = '30000000-0000-4000-8000-000000000002';
const food = '20000000-0000-4000-8000-000000000001';
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' }).format(new Date());
const online = (value: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, value });

function pageData(ai: PersonalPageData['ai'] = { available: true, used: 2, limit: 20 }): PersonalPageData {
  const space = { id, name: '日常', access: 'PARTICIPANT' as const, mode: 'PERSONAL_EXPENSES' as const, status: 'ACTIVE' as const,
    currency: 'TWD', timezone: 'Asia/Taipei', opened_on: '2026-01-01', group_id: null, owner_user_id: id,
    role: 'MANAGER' as const, version: 2, first_formal_record_at: null };
  const record = { id, space_id: id, title: '舊午餐', amount_minor: '12500', currency: 'TWD', occurred_on: '2026-01-15', note: null,
    category_id: food, tag_ids: [], version: 1, status: 'ACTIVE' as const, created_by: id, updated_by: id,
    created_at: '2026-01-15T00:00:00.000Z', updated_at: '2026-01-15T00:00:00.000Z', entry_type: 'MANUAL' as const, category_name: '午餐' };
  return { spaces: [space, { ...space, id: other, name: '旅行' }], selected: space, terms: [], ai, monthData: { space_id: id, mode: 'PERSONAL_EXPENSES', currency: 'TWD', month: '2026-01',
    space_version: 2, view_version: 'a'.repeat(64), spending_minor: '12500', categories: [], items: [record], next_cursor: null } };
}
const row = (over: object = {}) => ({ row: 1, occurred_on: today, title: '拉麵', amount_minor: '28000', amount_parts_minor: ['28000'], category_id: food, tag_ids: [other],
  source: 'AI', reason_key: 'AI', reason_params: {}, flags: [], ...over });
const answer = (...rows: object[]) => calls.request.mockResolvedValue({ data: { usage: { used: 3, limit: 20 }, rows } });
const parses = () => calls.request.mock.calls.filter(([path]) => String(path).endsWith('/parse-text'));
const textButton = () => screen.getByRole('button', { name: /^用一段話/ });
const formButton = () => screen.getByRole('button', { name: '填表格' });
// Look unify: the page has no record button of its own; the floating button opens the dialog with ?quick=1.
let shown: { props: Parameters<typeof PersonalPage>[0]; rerender: ReturnType<typeof render>['rerender'] };
function show(props: Parameters<typeof PersonalPage>[0]) {
  const view = render(<PersonalPage {...props} />);
  shown = { props, rerender: view.rerender };
  return view;
}
const openDialog = async () => { shown.rerender(<PersonalPage {...shown.props} quick />); };

async function writeSentence(sentence = '今天拉麵 280') {
  await openDialog(); await userEvent.click(textButton());
  await userEvent.type(screen.getByRole('textbox', { name: /花了什麼/ }), sentence);
  await userEvent.click(screen.getByRole('button', { name: '我知道了' }));
}
const organize = () => userEvent.click(screen.getByRole('button', { name: '整理' }));

describe('recording by sentence', () => {
  beforeEach(() => { calls.request.mockReset(); calls.push.mockReset(); calls.replace.mockReset(); window.localStorage.clear(); online(true); });
  afterEach(() => { cleanup(); online(true); });

  it('offers the choice only for a new expense and only when AI is available', async () => {
    const { unmount } = show({ data: pageData({ available: false, used: 0, limit: 20 }) });
    await openDialog();
    expect(screen.queryByRole('button', { name: '填表格' })).not.toBeInTheDocument();
    unmount();
    show({ data: pageData() });
    await userEvent.click(screen.getByRole('button', { name: '編輯 舊午餐' }));
    expect(screen.queryByRole('button', { name: '填表格' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '關閉' }));
    await openDialog();
    expect(formButton()).toHaveAttribute('aria-pressed', 'true');
    expect(textButton()).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows "new" until the sentence was opened once, and remembers the last way on this device', async () => {
    const { unmount } = show({ data: pageData() });
    await openDialog();
    expect(textButton()).toHaveTextContent('新');
    await userEvent.click(textButton());
    expect(screen.getByText('今天還可以用 18 次')).toBeVisible();
    await userEvent.click(formButton());
    expect(textButton()).not.toHaveTextContent('新');
    await userEvent.click(textButton());
    unmount();
    show({ data: pageData() });
    await openDialog();
    expect(textButton()).toHaveAttribute('aria-pressed', 'true');
  });

  it('is off while offline, and starts on the form even when the sentence was used last', async () => {
    window.localStorage.setItem('mimic.expenseEntryMode', 'text'); online(false);
    show({ data: pageData() });
    await openDialog();
    expect(textButton()).toBeDisabled();
    expect(textButton()).toHaveAccessibleDescription('目前離線，連上網路後才能使用 AI。');
    expect(formButton()).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the sentence on screen when the connection drops while writing', async () => {
    show({ data: pageData() });
    await writeSentence();
    act(() => { online(false); window.dispatchEvent(new Event('offline')); });
    expect(screen.getByRole('textbox', { name: /花了什麼/ })).toHaveValue('今天拉麵 280');
    expect(screen.getByRole('button', { name: '整理' })).toBeDisabled();
  });

  it('fills the form with one expense, saves a draft and records it the usual way', async () => {
    show({ data: pageData() });
    await writeSentence(); answer(row()); await organize();
    expect(await screen.findByLabelText('支出名稱')).toHaveValue('拉麵');
    expect(screen.getByLabelText('金額（TWD）')).toHaveValue('280');
    expect(screen.getByLabelText('支出日期')).toHaveValue(today);
    expect(screen.getByTestId('picked')).toHaveTextContent(`${food}|${other}`);
    expect(formButton()).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('已照你寫的填好，請檢查後再儲存。').parentElement).toHaveFocus();
    expect(Object.keys(window.localStorage).some(key => key.startsWith('mimic:expense-draft:v1:') && key.endsWith(':CREATE:new'))).toBe(true);
    expect(JSON.parse(parses()[0][1].body)).toMatchObject({ text: '今天拉麵 280', locale: 'zh-TW' });
    calls.request.mockReset(); calls.request.mockRejectedValue(new Error('network'));
    await userEvent.click(screen.getByRole('button', { name: '確認記帳' }));
    await waitFor(() => expect(calls.request).toHaveBeenCalled());
    expect(calls.request.mock.calls[0][0]).toBe(`/api/app/spaces/${id}/personal-expenses`);
    expect(JSON.parse(calls.request.mock.calls[0][1].body)).toMatchObject({ title: '拉麵', amount_minor: '28000', category_id: food, tag_ids: [other] });
  });

  it.each([
    [{ flags: ['AMOUNT_UNVERIFIED'] }, /^金額請確認/, '280', today],
    [{ flags: ['DATE_ASSUMED'] }, /^日期請確認/, '280', today],
    [{ flags: ['AMOUNT_MISSING'], amount_minor: null }, /^沒有找到金額/, '', today],
    [{ flags: ['CURRENCY_MISMATCH'] }, '幣別和寶箱不同', '', today],
    [{ duplicate_of: { expense_id: id, occurred_on: today, title: '拉麵', amount_minor: '28000' } }, '這個寶箱今天已經有一筆很像的帳目。', '280', today],
  ])('explains what to check above the form (%#)', async (over, message, amount, date) => {
    show({ data: pageData() });
    await writeSentence(); answer(row(over)); await organize();
    expect(await screen.findByText(message)).toBeVisible();
    expect(screen.getByLabelText('金額（TWD）')).toHaveValue(amount);
    expect(screen.getByLabelText('支出日期')).toHaveValue(date);
    expect(screen.getByRole('button', { name: '確認記帳' })).toBeEnabled();
  });

  it('leaves a refund in the sentence and the form untouched', async () => {
    show({ data: pageData() });
    await writeSentence('咖啡退款 50'); answer(row({ flags: ['REFUND_OR_INCOME'] })); await organize();
    expect(await screen.findByText('記一筆只記支出，退款請到匯入帳目處理。')).toBeVisible();
    expect(screen.getByRole('textbox', { name: /花了什麼/ })).toHaveValue('咖啡退款 50');
    await userEvent.click(formButton());
    expect(screen.getByLabelText('支出名稱')).toHaveValue('');
  });

  it('hands several expenses to the review list without asking the AI again', async () => {
    show({ data: pageData() });
    await writeSentence('拉麵 280，牛奶 95'); answer(row(), row({ row: 2, title: '牛奶', amount_minor: '9500' })); await organize();
    expect(await screen.findByText('整理出 2 筆，到確認清單檢查後一次匯入。')).toBeVisible();
    expect(screen.queryByRole('button', { name: '整理' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '到確認清單' }));
    expect(calls.push).toHaveBeenCalledWith(`/app/personal/import?space=${id}&mode=text`);
    expect(loadDraft(id)).toMatchObject({ kind: 'TEXT', fresh: true, fileName: '拉麵 280，牛奶 95', candidates: [{ title: '拉麵', checked: true }, { title: '牛奶' }] });
    expect(window.localStorage.getItem(`mimic.importText.${id}`)).toBeNull();
    expect(parses()).toHaveLength(1);
  });

  it('warns before a new list replaces one that was not imported yet', async () => {
    show({ data: pageData() });
    await writeSentence('拉麵 280，牛奶 95'); answer(row(), row({ row: 2, title: '牛奶' })); await organize();
    await userEvent.click(await screen.findByRole('button', { name: '到確認清單' }));
    saveDraft(id, { ...loadDraft(id)!, fileName: '舊清單', fresh: undefined });
    await userEvent.type(screen.getByRole('textbox', { name: /花了什麼/ }), '。'); await organize();
    expect(await screen.findByText(/還有一份沒匯入的清單/)).toBeVisible();
    expect(screen.getByRole('link', { name: '先看原本的清單' })).toHaveAttribute('href', `/app/personal/import?space=${id}`);
    expect(loadDraft(id)?.fileName).toBe('舊清單');
  });

  it('keeps the sentence and reuses its request id after a failure; the daily limit turns the button off', async () => {
    show({ data: pageData() });
    await writeSentence(); calls.request.mockRejectedValue(new AppClientError(503, 'LLM_UNAVAILABLE')); await organize();
    expect(await screen.findByRole('alert')).toHaveTextContent('AI 服務暫時不能用');
    calls.request.mockRejectedValue(new AppClientError(429, 'AI_DAILY_LIMIT')); await organize();
    expect(await screen.findByText(/今天的 AI 次數用完了/)).toBeVisible();
    expect(screen.getByRole('button', { name: '整理' })).toBeDisabled();
    const ids = parses().map(call => JSON.parse(call[1].body).request_id);
    expect(ids).toHaveLength(2); expect(ids[0]).toBe(ids[1]);
  });

  it('keeps typed form values while the sentence is shown', async () => {
    show({ data: pageData() });
    await openDialog(); await userEvent.type(screen.getByLabelText('支出名稱'), '寫到一半');
    await userEvent.click(textButton()); await userEvent.click(formButton());
    expect(screen.getByLabelText('支出名稱')).toHaveValue('寫到一半');
    expect(screen.queryByRole('button', { name: '檢視草稿' })).not.toBeInTheDocument();
  });

  it('asks about an unsent draft before a sentence can replace it', async () => {
    saveExpenseDraft({ actorUserId: id, groupId: null, spaceId: id, mode: 'PERSONAL_EXPENSES', operation: 'CREATE', resourceId: null, spaceVersion: 2, recordVersion: null, writable: true },
      { title: '沒送出的晚餐', amount: '90', occurred_on: '2026-01-15', note: '', category_id: '', tag_ids: [] });
    show({ data: pageData() });
    await writeSentence();
    expect(screen.getByRole('button', { name: '整理' })).toBeDisabled();
    const [review] = screen.getAllByRole('button').filter(button => button.closest('.draft-recovery') && button.closest('form:not([hidden])'));
    await userEvent.click(review);
    expect(screen.getByLabelText('支出名稱')).toHaveValue('沒送出的晚餐');
    expect(formButton()).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('the app shortcut', () => {
  beforeEach(() => { calls.replace.mockReset(); window.localStorage.clear(); online(true); });
  afterEach(() => { cleanup(); online(true); });

  it('opens on the sentence with the cursor in the box', async () => {
    render(<PersonalPage data={pageData()} quick entry="text" preferRecentChest />);
    await waitFor(() => expect(screen.getByRole('textbox', { name: /花了什麼/ })).toHaveFocus());
    expect(calls.replace).not.toHaveBeenCalled();
  });

  it('moves to the personal chest used last before it opens the dialog', () => {
    window.localStorage.setItem('mimic_recent_expense_spaces', JSON.stringify(['90000000-0000-4000-8000-000000000009', other, id]));
    render(<PersonalPage data={pageData()} quick entry="text" preferRecentChest />);
    expect(calls.replace).toHaveBeenCalledWith(`/app/personal?space=${other}&quick=1&entry=text`);
    expect(screen.queryByRole('textbox', { name: /花了什麼/ })).not.toBeInTheDocument();
  });

  it('falls back to the form without AI or offline', () => {
    const { unmount } = render(<PersonalPage data={pageData({ available: false, used: 0, limit: 20 })} quick entry="text" preferRecentChest />);
    expect(screen.getByLabelText('支出名稱')).toBeVisible();
    unmount(); online(false);
    render(<PersonalPage data={pageData()} quick entry="text" preferRecentChest />);
    expect(screen.getByLabelText('支出名稱')).toBeVisible();
  });
});
