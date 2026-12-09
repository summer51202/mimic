import { render } from "@/test/render-with-intl";
import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HomeCard } from '@/shared/api/home-contracts';
import { QuickExpense } from './quick-expense';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: true });
});
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const card = (mode: 'PERSONAL_EXPENSES' | 'SHARED_EXPENSES' | 'POOLED_FUND', n: number): Extract<HomeCard, { access: 'PARTICIPANT' }> => {
  const base = { access: 'PARTICIPANT' as const, id: id(n), name: `${mode}-${n}`, currency: 'TWD', status: 'ACTIVE' as const, recent_activity: [], latest_recorded: null };
  if (mode === 'PERSONAL_EXPENSES') return { ...base, mode, month: '2026-09', spending_minor: '0', recent_categories: [] };
  if (mode === 'SHARED_EXPENSES') return { ...base, mode, spending_minor: '0', current_user_position_minor: '0', pending_batch: null };
  return { ...base, mode, book_balance_minor: '0', pending_reimbursement_minor: '0', available_balance_minor: '0', shortfall_minor: '0', next_occurrence: null };
};

describe('quick expense routing', () => {
  it('remains visibly disabled offline without a fake hash navigation', () => {
    Object.defineProperty(window.navigator, 'onLine', { configurable: true, value: false });
    render(<QuickExpense cards={[card('PERSONAL_EXPENSES', 1)]} />);
    const action = screen.getByText('記一筆支出');
    expect(action).toHaveAttribute('aria-disabled', 'true');
    expect(action).not.toHaveAttribute('href');
  });
  it('skips selection for one box and routes to that mode form', () => {
    render(<QuickExpense cards={[card('POOLED_FUND', 1)]} />);
    expect(screen.getByRole('link', { name: '記一筆支出' })).toHaveAttribute('href', `/app/spaces/${id(1)}?quick=1`);
  });

  it('offers only active participant boxes when multiple modes exist', async () => {
    const governance = { access: 'GOVERNANCE' as const, id: id(4), name: 'Hidden', mode: 'POOLED_FUND' as const, status: 'ACTIVE' as const };
    render(<QuickExpense cards={[card('PERSONAL_EXPENSES', 1), card('SHARED_EXPENSES', 2), { ...card('POOLED_FUND', 3), status: 'ARCHIVED' }, governance]} />);
    await userEvent.click(screen.getByRole('button', { name: '記一筆支出' }));
    expect(screen.getByRole('link', { name: /PERSONAL_EXPENSES-1/ })).toHaveAttribute('href', `/app/personal?space=${id(1)}&quick=1`);
    expect(screen.getByRole('link', { name: /SHARED_EXPENSES-2/ })).toHaveAttribute('href', `/app/spaces/${id(2)}?quick=1`);
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument();
    expect(screen.queryByText('POOLED_FUND-3')).not.toBeInTheDocument();
  });

  it('lists every chest grouped by my chests and each group, recent first', async () => {
    window.localStorage.setItem('mimic_recent_expense_spaces', JSON.stringify([id(5)]));
    const governance = { access: 'GOVERNANCE' as const, id: id(9), name: 'Hidden', mode: 'POOLED_FUND' as const, status: 'ACTIVE' as const };
    render(<QuickExpense cards={[]} sections={[
      { groupId: null, name: null, cards: [card('PERSONAL_EXPENSES', 1)] },
      { groupId: 'g1', name: '旅伴', cards: [card('SHARED_EXPENSES', 4), card('POOLED_FUND', 5), governance] },
      { groupId: 'g2', name: '空團', cards: [governance] },
    ]} />);
    await userEvent.click(screen.getByRole('button', { name: '記一筆支出' }));
    const groups = screen.getAllByRole('region');
    expect(groups.map((group) => group.querySelector('h3')?.textContent)).toEqual(['旅伴', '我的寶箱']);
    expect(within(groups[0]).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      `/app/spaces/${id(5)}?quick=1`, `/app/spaces/${id(4)}?quick=1`,
    ]);
    expect(within(groups[1]).getByRole('link', { name: /PERSONAL_EXPENSES-1/ })).toHaveAttribute('href', `/app/personal?space=${id(1)}&quick=1`);
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument();
    expect(screen.queryByText('空團')).not.toBeInTheDocument();
    await userEvent.click(within(groups[0]).getByRole('link', { name: /SHARED_EXPENSES-4/ }));
    expect(JSON.parse(window.localStorage.getItem('mimic_recent_expense_spaces')!)).toEqual([id(4), id(5)]);
  });

  it('opens the only recordable chest directly even when it is in another context', () => {
    render(<QuickExpense cards={[]} sections={[
      { groupId: null, name: null, cards: [] },
      { groupId: 'g1', name: '旅伴', cards: [card('SHARED_EXPENSES', 2)] },
    ]} />);
    expect(screen.getByRole('link', { name: '記一筆支出' })).toHaveAttribute('href', `/app/spaces/${id(2)}?quick=1`);
  });

  it('still sends people to create a chest when no context has one to record in', () => {
    const { unmount } = render(<QuickExpense cards={[]} sections={[{ groupId: null, name: null, cards: [] }]} />);
    expect(screen.getByRole('link', { name: '先建立可記帳的寶箱' })).toHaveAttribute('href', '/app/personal');
    unmount();
    render(<QuickExpense cards={[]} sections={[
      { groupId: null, name: null, cards: [] },
      { groupId: 'g1', name: '旅伴', cards: [{ ...card('POOLED_FUND', 3), status: 'ARCHIVED' }] },
    ]} />);
    expect(screen.getByRole('link', { name: '先建立可記帳的寶箱' })).toHaveAttribute('href', '/app/groups');
  });

  it('shows the current context at once and reads the other contexts only when the picker opens', async () => {
    let resolve: (cards: HomeCard[]) => void = () => {};
    const load = vi.fn((groupId: string | null) => new Promise<HomeCard[]>((done) => { if (groupId === 'g2') resolve = done; else done([card('PERSONAL_EXPENSES', 1)]); }));
    render(<QuickExpense cards={[card('SHARED_EXPENSES', 4)]} current="g1" load={load}
      contexts={[{ groupId: null, name: null }, { groupId: 'g1', name: '旅伴' }, { groupId: 'g2', name: '室友' }]} />);
    expect(load).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: '記一筆支出' }));
    expect(load.mock.calls.map(([groupId]) => groupId)).toEqual([null, 'g2']);
    expect(screen.getByRole('link', { name: /SHARED_EXPENSES-4/ })).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('正在讀取其他寶箱…');
    await act(async () => resolve([card('POOLED_FUND', 7)]));
    expect(screen.getByRole('link', { name: /POOLED_FUND-7/ })).toBeVisible();
    expect(screen.getByRole('link', { name: /PERSONAL_EXPENSES-1/ })).toBeVisible();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    await userEvent.click(screen.getByRole('button', { name: '關閉快速記帳' }));
    await userEvent.click(screen.getByRole('button', { name: '記一筆支出' }));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keeps what loaded, reports a failed context and retries only that one', async () => {
    let fail = true;
    const load = vi.fn(async (groupId: string | null) => {
      if (groupId === 'g2' && fail) throw new Error('down');
      return [groupId === 'g2' ? card('POOLED_FUND', 7) : card('PERSONAL_EXPENSES', 1)];
    });
    render(<QuickExpense cards={[card('SHARED_EXPENSES', 4)]} current="g1" load={load} initiallyOpen
      contexts={[{ groupId: null, name: null }, { groupId: 'g1', name: '旅伴' }, { groupId: 'g2', name: '室友' }]} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('有些寶箱沒有讀取成功。');
    expect(screen.getByRole('link', { name: /PERSONAL_EXPENSES-1/ })).toBeVisible();
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: '再試一次' }));
    expect(await screen.findByRole('link', { name: /POOLED_FUND-7/ })).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(load.mock.calls.map(([groupId]) => groupId)).toEqual([null, 'g2', 'g2']);
  });

  it('offers to create a chest inside the picker when no context has one to record in', async () => {
    const load = vi.fn(async () => []);
    render(<QuickExpense cards={[]} current={null} load={load}
      contexts={[{ groupId: null, name: null }, { groupId: 'g1', name: '旅伴' }]} />);
    await userEvent.click(screen.getByRole('button', { name: '記一筆支出' }));
    expect(await screen.findByRole('link', { name: '先建立可記帳的寶箱' })).toHaveAttribute('href', '/app/personal');
  });
});
