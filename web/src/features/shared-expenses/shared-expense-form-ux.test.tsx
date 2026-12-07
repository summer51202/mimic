import { render } from "@/test/render-with-intl";
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SharedExpenseForm } from './shared-expense-form';

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/shared/api/app-fetch', async original => ({ ...await original<object>(), appFetch: mocks.request }));
vi.mock('../taxonomy/taxonomy-picker', () => ({ TaxonomyPicker: () => <span>類別與標籤</span> }));
const a = '10000000-0000-4000-8000-000000000001';
const b = '10000000-0000-4000-8000-000000000002';
const participants = [
  { id: a, user_id: a, display_name: '阿明', role: 'MANAGER' as const, effective_from: '2026-01-01', effective_to: null, avatar_class: null },
  { id: b, user_id: b, display_name: '阿美', role: 'PARTICIPANT' as const, effective_from: '2026-01-01', effective_to: null, avatar_class: null },
];
function record(allocations: { user_id: string; amount_minor: string }[], extra: { note?: string | null; tag_ids?: string[]; category_id?: string } = {}) {
  return { id: a, space_id: a, amount_minor: '1001', currency: 'TWD', occurred_on: '2026-01-01', title: '住宿', note: null,
    category_id: '20000000-0000-4000-8000-000000000016', tag_ids: [], status: 'ACTIVE' as const, version: 1, created_by: a, updated_by: a,
    created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z',
    payers: [{ user_id: a, amount_minor: '1001' }], allocations, ...extra };
}
function form(props: Partial<Parameters<typeof SharedExpenseForm>[0]> = {}) {
  return render(<SharedExpenseForm groupId={b} spaceId={a} spaceVersion={2} writable currency="TWD" timezone="Asia/Taipei" currentUserId={a}
    participants={participants} terms={[]} onSaved={vi.fn()} {...props} />);
}
const payload = (call = 0) => JSON.parse(mocks.request.mock.calls[call][1].body);

describe('SharedExpenseForm amounts (U1, V5)', () => {
  beforeEach(() => { mocks.request.mockReset(); mocks.request.mockRejectedValue(new Error('network')); localStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); });
  afterEach(cleanup);

  it('hides the payment amount for a single payer and posts the total as their payment, as before', async () => {
    form();
    expect(screen.queryByLabelText('付款金額－阿明')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('支出名稱'), '住宿');
    await userEvent.type(screen.getByLabelText('總金額（TWD）'), '12.5');
    await userEvent.click(screen.getByRole('button', { name: '確認記帳' }));
    await screen.findByRole('alert');
    expect(payload().payers).toEqual([{ user_id: a, amount_minor: '1250' }]);
    expect(payload().allocations).toEqual([{ user_id: a, amount_minor: '625' }, { user_id: b, amount_minor: '625' }]);
  });

  it('shows the running difference for several payers: short, over and exact', async () => {
    form();
    await userEvent.type(screen.getByLabelText('總金額（TWD）'), '10');
    await userEvent.click(screen.getByLabelText('付款人－阿美'));
    const payers = screen.getByRole('group', { name: '誰先付款' });
    const status = within(payers).getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    await userEvent.type(screen.getByLabelText('付款金額－阿明'), '4');
    expect(status).toHaveTextContent('還差 $6.00');
    await userEvent.type(screen.getByLabelText('付款金額－阿美'), '7');
    expect(status).toHaveTextContent('多了 $1.00');
    await userEvent.clear(screen.getByLabelText('付款金額－阿美'));
    await userEvent.type(screen.getByLabelText('付款金額－阿美'), '6');
    expect(status).toHaveTextContent('金額剛好');
  });

  it('fills the remaining amount into the only empty field, then keeps the unbalanced check on submit', async () => {
    form();
    await userEvent.type(screen.getByLabelText('支出名稱'), '住宿');
    await userEvent.type(screen.getByLabelText('總金額（TWD）'), '10');
    await userEvent.selectOptions(screen.getByLabelText('分攤方式'), 'FIXED');
    const shares = screen.getByRole('group', { name: '如何分攤' });
    expect(within(shares).queryByRole('button', { name: /填給/ })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('分攤金額－阿明'), '3.5');
    await userEvent.click(within(shares).getByRole('button', { name: '把剩下的 $6.50 填給 阿美' }));
    expect(screen.getByLabelText('分攤金額－阿美')).toHaveValue('6.50');
    expect(within(shares).getByRole('status')).toHaveTextContent('金額剛好');
    await userEvent.clear(screen.getByLabelText('分攤金額－阿美'));
    await userEvent.type(screen.getByLabelText('分攤金額－阿美'), '1');
    await userEvent.click(screen.getByRole('button', { name: '確認記帳' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('付款金額與分攤金額都必須分別等於總金額。');
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it('offers no fill while two fields are empty or the total is over', async () => {
    form();
    await userEvent.type(screen.getByLabelText('總金額（TWD）'), '10');
    await userEvent.selectOptions(screen.getByLabelText('分攤方式'), 'FIXED');
    const shares = screen.getByRole('group', { name: '如何分攤' });
    expect(within(shares).getByRole('status')).toHaveTextContent('還差 $10.00');
    expect(within(shares).queryByRole('button', { name: /填給/ })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('分攤金額－阿明'), '12');
    expect(within(shares).getByRole('status')).toHaveTextContent('多了 $2.00');
    expect(within(shares).queryByRole('button', { name: /填給/ })).not.toBeInTheDocument();
  });
});

describe('SharedExpenseForm editing (U2, U18)', () => {
  beforeEach(() => { mocks.request.mockReset(); mocks.request.mockRejectedValue(new Error('network')); localStorage.clear();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); });
  afterEach(cleanup);

  it('reopens an equal split as "split equally" and posts the same shares', async () => {
    form({ record: record([{ user_id: a, amount_minor: '501' }, { user_id: b, amount_minor: '500' }]) });
    expect(screen.getByLabelText('分攤方式')).toHaveValue('EQUAL');
    expect(screen.queryByLabelText('分攤金額－阿明')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '儲存修改' }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalled());
    expect(payload().allocations).toEqual([{ user_id: a, amount_minor: '501' }, { user_id: b, amount_minor: '500' }]);
  });

  it('keeps fixed amounts when the shares are not the equal split', () => {
    form({ record: record([{ user_id: a, amount_minor: '500' }, { user_id: b, amount_minor: '501' }]) });
    expect(screen.getByLabelText('分攤方式')).toHaveValue('FIXED');
    expect(screen.getByLabelText('分攤金額－阿美')).toHaveValue('5.01');
  });

  it('keeps "More" closed for a new expense', () => {
    form();
    const more = screen.getByText('更多').closest('details')!;
    expect(more).not.toHaveAttribute('open');
    expect(within(more).getByText('類別、標籤、備註')).toBeVisible();
    expect(screen.getByLabelText('共同備註')).not.toBeVisible();
  });

  it('opens "More" when an edited expense has a note or tags, and summarizes it', () => {
    form({ record: record([{ user_id: a, amount_minor: '501' }, { user_id: b, amount_minor: '500' }], { note: '含早餐', tag_ids: [a, b] }) });
    const more = screen.getByText('更多').closest('details')!;
    expect(more).toHaveAttribute('open');
    expect(within(more).getByText('2 個標籤 · 有備註')).toBeVisible();
    expect(screen.getByLabelText('共同備註')).toBeVisible();
  });

  it('opens "More" for a chosen category but not for the uncategorized fallback', () => {
    form({ record: record([{ user_id: a, amount_minor: '501' }, { user_id: b, amount_minor: '500' }], { category_id: a }) });
    expect(screen.getByText('更多').closest('details')).toHaveAttribute('open');
  });

  it('keeps "More" closed when the edited expense has no category, tags or note, and opens it on request', async () => {
    form({ record: record([{ user_id: a, amount_minor: '501' }, { user_id: b, amount_minor: '500' }]) });
    const more = screen.getByText('更多').closest('details')!;
    expect(more).not.toHaveAttribute('open');
    // jsdom does not run the summary's keyboard activation; Enter/Space are checked in the browser run (report).
    await userEvent.click(within(more).getByText('更多'));
    await waitFor(() => expect(more).toHaveAttribute('open'));
  });
});
