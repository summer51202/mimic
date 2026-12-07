import { cleanup, screen, within } from '@testing-library/react';
import { render } from '@/test/render-with-intl';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appFetch, AppClientError } from '@/shared/api/app-fetch';
import type { PooledCorrection } from '@/shared/api/pooled-finance-contracts';
import { pooledWorkspaceSchema } from '@/shared/api/pooled-finance-contracts';
import type { PooledWorkspaceData } from './pooled-queries';
import { PooledWorkspace } from './pooled-workspace';
import { pooledCorrectionDelta, pooledCorrectionView } from './pooled-correction';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/shared/api/app-fetch', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/app-fetch')>()), appFetch: vi.fn(),
}));
const appFetchMock = vi.mocked(appFetch);
const id = (n: number) => `20000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const owner = id(1);
const member = id(2);
const spaceId = id(3);
const groupId = id(4);
const contributionA = id(11);
const contributionB = id(12);
const reimbursementId = id(21);
const fundExpenseId = id(22);
const advanceId = id(23);
const returnSent = id(31);
const returnAwaiting = id(32);
const at = '2026-09-12T01:00:00.000Z';

function correction(n: number, source_kind: PooledCorrection['source_kind'], source_id: string, amount_minor: string, reason: string, created_at = at): PooledCorrection {
  return { id: id(100 + n), space_id: spaceId, source_kind, source_id, amount_minor, occurred_on: '2026-09-12', reason, created_by: owner, created_at };
}

const occurrence = (n: number, user: string, amount: string, contribution_id: string | null, due_on = '2026-09-01') => ({
  id: id(40 + n), commitment_id: id(5), participant_user_id: user, due_on, amount_minor: amount,
  status: 'CONFIRMED' as const, timing: null, version: 2, confirmed_by: user, confirmed_at: at,
  skipped_by: null, skipped_at: null, canceled_by: null, canceled_at: null, contribution_id,
});

const record = (recordId: string, title: string, amount: string) => ({ id: recordId, space_id: spaceId, amount_minor: amount, currency: 'TWD',
  occurred_on: '2026-09-12', title, note: null, category_id: owner, tag_ids: [], status: 'ACTIVE' as const, version: 1,
  created_by: owner, updated_by: owner, created_at: at, updated_at: at });

function fixture({ role = 'MANAGER', status = 'ACTIVE', viewer = owner }: {
  role?: 'MANAGER' | 'PARTICIPANT'; status?: 'ACTIVE' | 'CLOSING' | 'ARCHIVED'; viewer?: string;
} = {}) {
  const workspace = {
    summary: { book_balance_minor: '100', pending_reimbursement_minor: '0', available_balance_minor: '100', sent_awaiting_receipt_minor: '300', shortfall_minor: '0' },
    commitments: [{ id: id(5), space_id: spaceId, name: '每月投入', cadence: 'MONTHLY', interval: 1, starts_on: '2026-09-01',
      ends_on: null, generated_through: '2026-09-01', status: 'ACTIVE', version: 1,
      assignments: [{ user_id: owner, amount_minor: '1000' }, { user_id: member, amount_minor: '500' }],
      occurrences: [occurrence(1, owner, '1000', contributionA),
        occurrence(2, member, '500', contributionB)] }],
    expenses: [
      { record: record(fundExpenseId, '露營場地', '200'), payment_source: 'FUND_PAID', advanced_by_user_id: null, reimbursement: null },
      { record: record(advanceId, '食材', '300'), payment_source: 'PARTICIPANT_ADVANCED', advanced_by_user_id: member,
        reimbursement: { id: reimbursementId, expense_id: advanceId, participant_user_id: member, amount_minor: '300', status: 'SENT', version: 2,
          sent_by: owner, sent_at: at, received_by: null, received_at: null } },
    ],
    corrections: [
      correction(1, 'CONTRIBUTION', contributionA, '-100', '先記錯了', '2026-09-12T01:00:00.000Z'),
      correction(2, 'CONTRIBUTION', contributionA, '-100', '再修正一次', '2026-09-12T02:00:00.000Z'),
      correction(3, 'REIMBURSEMENT', reimbursementId, '50', '收據比較少'),
      correction(4, 'EXPENSE', fundExpenseId, '20', '場地費退了一點'),
    ],
    return_plan: { id: id(30), space_id: spaceId, status: 'ACTIVE', version: 1, created_by: owner, created_at: at, returns: [
      { id: returnSent, plan_id: id(30), recipient_user_id: member, amount_minor: '600', status: 'SENT', version: 2,
        sent_by: owner, sent_at: at, received_by: null, received_at: null },
      { id: returnAwaiting, plan_id: id(30), recipient_user_id: owner, amount_minor: '400', status: 'AWAITING_PAYMENT', version: 1,
        sent_by: null, sent_at: null, received_by: null, received_at: null },
    ] },
  };
  return {
    space: { id: spaceId, name: '生活金庫', access: 'PARTICIPANT', mode: 'POOLED_FUND', status, currency: 'TWD',
      timezone: 'Asia/Taipei', opened_on: '2026-09-01', group_id: groupId, owner_user_id: null, role, version: 4, first_formal_record_at: at },
    group: { id: groupId, name: '我們家', group_type: 'GROUP', default_currency: 'TWD', status: 'ACTIVE', role: 'member', current_user_id: viewer },
    members: [
      { user_id: owner, display_name: '小明', mimic_id: 'MIMIC-AAAA-BBBB', role: 'member', status: 'active', avatar_class: null },
      { user_id: member, display_name: '小美', mimic_id: 'MIMIC-CCCC-DDDD', role: 'member', status: 'active', avatar_class: null },
    ],
    participants: [
      { id: owner, user_id: owner, display_name: '小明', role: 'MANAGER', effective_from: '2026-09-01', effective_to: null, avatar_class: null },
      { id: member, user_id: member, display_name: '小美', role: 'PARTICIPANT', effective_from: '2026-09-01', effective_to: null, avatar_class: null },
    ],
    terms: [{ id: owner, canonical_id: owner, kind: 'CATEGORY', scope: 'SYSTEM', name: '餐飲', status: 'ACTIVE', version: 1 }],
    workspace: pooledWorkspaceSchema.parse(workspace),
  } as PooledWorkspaceData;
}

beforeEach(() => {
  appFetchMock.mockReset();
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open'); } });
});
afterEach(cleanup);

const correctionButtons = () => screen.queryAllByRole('button', { name: /^更正：/ });

describe('pooled correction values', () => {
  const corrections = fixture().workspace.corrections;

  it('moves contributions with the record and outflows against it', () => {
    const contribution = pooledCorrectionView(corrections, 'CONTRIBUTION', contributionA, '1000');
    expect(contribution).toMatchObject({ currentMinor: '800', count: 2 });
    expect(contribution.latest?.reason).toBe('再修正一次');
    expect(pooledCorrectionDelta(contribution, '0')).toEqual({ recordDifference: '-800', amountMinor: '-800' });
    const repayment = pooledCorrectionView(corrections, 'REIMBURSEMENT', reimbursementId, '300');
    expect(repayment.currentMinor).toBe('250');
    expect(pooledCorrectionDelta(repayment, '200')).toEqual({ recordDifference: '-50', amountMinor: '50' });
    const giveBack = pooledCorrectionView([], 'RETURN', returnSent, '600');
    expect(giveBack).toMatchObject({ currentMinor: '600', count: 0, latest: undefined });
    expect(pooledCorrectionDelta(giveBack, '550')).toEqual({ recordDifference: '-50', amountMinor: '50' });
    expect(pooledCorrectionDelta(giveBack, '650')).toEqual({ recordDifference: '50', amountMinor: '-50' });
  });

  it('breaks equal creation times by id when choosing the latest reason', () => {
    const same = [correction(9, 'RETURN', returnSent, '1', '較大的 id'), correction(8, 'RETURN', returnSent, '1', '較小的 id')];
    expect(pooledCorrectionView(same, 'RETURN', returnSent, '600').latest?.reason).toBe('較大的 id');
  });
});

describe('pooled correction entry points', () => {
  it('offers corrections to a manager on confirmed contributions, sent repayments and sent returns only', () => {
    render(<PooledWorkspace initial={fixture()} />);
    expect(correctionButtons().map((button) => button.getAttribute('aria-label'))).toEqual([
      '更正：小明 2026-09-01 的投入', '更正：小美 2026-09-01 的投入', '更正：給小美的代墊還款（食材）', '更正：給小美的退回',
    ]);
    expect(correctionButtons().every((button) => button.textContent === '更正')).toBe(true);
  });

  it('labels corrected rows for everyone while keeping the original amounts', () => {
    render(<PooledWorkspace initial={fixture({ role: 'PARTICIPANT', viewer: member })} />);
    expect(correctionButtons()).toHaveLength(0);
    expect(screen.getByText('已更正 2 次 · 更正後 $8.00')).toBeVisible();
    expect(screen.getByText('最新更正原因：再修正一次')).toBeVisible();
    expect(screen.getByText('已更正 1 次 · 更正後 $2.50')).toBeVisible();
    expect(screen.getByText('已更正 1 次 · 更正後 $1.80')).toBeVisible();
    expect(screen.getByText('$10.00')).toBeVisible();
    expect(screen.getAllByText('$3.00').length).toBeGreaterThan(0);
  });

  it('tells two contributions and two repayments of the same person apart', async () => {
    const data = fixture();
    const [commitment] = data.workspace.commitments;
    commitment.occurrences.push(occurrence(3, member, '500', id(13), '2026-10-01'));
    const [, advance] = data.workspace.expenses;
    data.workspace.expenses.push({ ...advance, record: { ...advance.record, id: id(24), title: '瓦斯罐' },
      reimbursement: { ...advance.reimbursement!, id: id(25), expense_id: id(24) } });
    render(<PooledWorkspace initial={data} />);
    const names = correctionButtons().map((button) => button.getAttribute('aria-label'));
    expect(names).toEqual([
      '更正：小明 2026-09-01 的投入', '更正：小美 2026-09-01 的投入', '更正：小美 2026-10-01 的投入',
      '更正：給小美的代墊還款（食材）', '更正：給小美的代墊還款（瓦斯罐）', '更正：給小美的退回',
    ]);
    expect(new Set(names).size).toBe(names.length);
    await userEvent.click(screen.getByRole('button', { name: '更正：小美 2026-10-01 的投入' }));
    expect(within(screen.getByRole('dialog', { name: '更正這筆紀錄' })).getByText('小美 2026\u2060-\u206010\u2060-\u206001 的投入 · 原金額 $5.00')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: '關閉' }));
    await userEvent.click(screen.getByRole('button', { name: '更正：給小美的代墊還款（瓦斯罐）' }));
    expect(within(screen.getByRole('dialog', { name: '更正這筆紀錄' })).getByText('給小美的代墊還款（瓦斯罐） · 原金額 $3.00')).toBeVisible();
  });

  it('offers no correction for a confirmed occurrence without a contribution', () => {
    const data = fixture();
    data.workspace.commitments[0].occurrences[0].contribution_id = null;
    render(<PooledWorkspace initial={data} />);
    expect(screen.queryByRole('button', { name: /^更正：小明/ })).not.toBeInTheDocument();
  });

  it('keeps entry points while closing and removes them once archived', () => {
    render(<PooledWorkspace initial={fixture({ status: 'CLOSING' })} />);
    expect(correctionButtons()).toHaveLength(4);
    cleanup();
    render(<PooledWorkspace initial={fixture({ status: 'ARCHIVED' })} />);
    expect(correctionButtons()).toHaveLength(0);
  });

  it('disables entry points while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(<PooledWorkspace initial={fixture()} />);
    window.dispatchEvent(new Event('offline'));
    expect(correctionButtons().every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    vi.restoreAllMocks();
  });
});

describe('pooled correction dialog', () => {
  it('turns a lower repayment into a positive ledger correction and refreshes', async () => {
    const initial = fixture();
    appFetchMock
      .mockResolvedValueOnce({ data: { correction: correction(5, 'REIMBURSEMENT', reimbursementId, '50', '實付 2 元'), summary: initial.workspace.summary } })
      .mockResolvedValueOnce({ data: initial.space })
      .mockResolvedValueOnce({ data: initial.workspace })
      .mockResolvedValueOnce({ data: initial.participants });
    render(<PooledWorkspace initial={initial} />);
    await userEvent.click(screen.getByRole('button', { name: '更正：給小美的代墊還款（食材）' }));
    const dialog = screen.getByRole('dialog', { name: '更正這筆紀錄' });
    expect(within(dialog).getByText('給小美的代墊還款（食材） · 原金額 $3.00')).toBeVisible();
    expect(within(dialog).getByText('目前（更正後）$2.50')).toBeVisible();
    const amount = within(dialog).getByLabelText('正確金額（TWD）');
    await userEvent.type(amount, '2.5');
    expect(within(dialog).getByText('金額沒有變動，不需要更正。')).toBeVisible();
    expect(within(dialog).getByRole('button', { name: '確認建立更正' })).toBeDisabled();
    await userEvent.clear(amount);
    await userEvent.type(amount, '2');
    expect(within(dialog).getByText('差額：-$0.50')).toBeVisible();
    await userEvent.type(within(dialog).getByLabelText('更正原因'), ' 實付 2 元 ');
    await userEvent.click(within(dialog).getByRole('button', { name: '確認建立更正' }));
    const [path, init] = appFetchMock.mock.calls[0];
    expect(path).toBe(`/api/app/spaces/${spaceId}/pooled-funds/corrections`);
    expect(JSON.parse(String(init?.body))).toMatchObject({ source_kind: 'REIMBURSEMENT', source_id: reimbursementId, amount_minor: '50', reason: '實付 2 元' });
    expect(await screen.findByText('已建立更正，帳面餘額已更新。')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('dialog', { name: '更正這筆紀錄' })).not.toBeInTheDocument();
  });

  it('corrects a contribution to zero, shows mapped errors in the dialog and retries with the same request id', async () => {
    appFetchMock.mockRejectedValue(new AppClientError(404, 'POOLED_CORRECTION_SOURCE_NOT_FOUND'));
    render(<PooledWorkspace initial={fixture()} />);
    await userEvent.click(screen.getByRole('button', { name: '更正：小明 2026-09-01 的投入' }));
    const dialog = screen.getByRole('dialog', { name: '更正這筆紀錄' });
    await userEvent.type(within(dialog).getByLabelText('正確金額（TWD）'), '0');
    expect(within(dialog).getByText('差額：-$8.00')).toBeVisible();
    await userEvent.type(within(dialog).getByLabelText('更正原因'), '其實沒有投入');
    const submit = within(dialog).getByRole('button', { name: '確認建立更正' });
    await userEvent.click(submit);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('這筆紀錄的狀態已變更，請重新讀取後再試。');
    await userEvent.click(submit);
    const bodies = appFetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toMatchObject({ source_kind: 'CONTRIBUTION', source_id: contributionA, amount_minor: '-800' });
    expect(bodies[0].request_id).toBe(bodies[1].request_id);
  });

  it('validates the date range and reason before sending', async () => {
    render(<PooledWorkspace initial={fixture()} />);
    await userEvent.click(screen.getByRole('button', { name: '更正：給小美的退回' }));
    const dialog = screen.getByRole('dialog', { name: '更正這筆紀錄' });
    expect(within(dialog).getByLabelText('更正日期')).toHaveAttribute('min', '2026-09-01');
    expect(within(dialog).queryByText(/目前（更正後）/)).not.toBeInTheDocument();
    await userEvent.type(within(dialog).getByLabelText('正確金額（TWD）'), '5.5');
    expect(within(dialog).getByText('差額：-$0.50')).toBeVisible();
    await userEvent.click(within(dialog).getByRole('button', { name: '確認建立更正' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('更正日期必須在寶箱開立日到今天之間，金額不能是負數。');
    expect(appFetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['POOLED_CORRECTION_INVALID', '更正日期必須在寶箱開立日到今天之間，金額不能是負數。'],
    ['POOLED_SPACE_STATE_CONFLICT', '這個動作不適用於目前的寶箱狀態。'],
    ['SOMETHING_ELSE', '更正尚未確認。相同內容重試不會建立重複更正。'],
  ])('maps %s', async (code, message) => {
    appFetchMock.mockRejectedValue(new AppClientError(409, code));
    render(<PooledWorkspace initial={fixture()} />);
    await userEvent.click(screen.getByRole('button', { name: '更正：給小美的退回' }));
    const dialog = screen.getByRole('dialog', { name: '更正這筆紀錄' });
    await userEvent.type(within(dialog).getByLabelText('正確金額（TWD）'), '5');
    await userEvent.type(within(dialog).getByLabelText('更正原因'), '對帳');
    await userEvent.click(within(dialog).getByRole('button', { name: '確認建立更正' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
  });
});
