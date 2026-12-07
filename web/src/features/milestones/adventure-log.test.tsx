import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appFetch } from '@/shared/api/app-fetch';
import { IntlTestProvider, render } from '@/test/render-with-intl';
import { AdventureLog, milestoneDate } from './adventure-log';

vi.mock('@/shared/api/app-fetch', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/app-fetch')>()),
  appFetch: vi.fn(),
}));
afterEach(() => { cleanup(); vi.mocked(appFetch).mockReset(); vi.useRealTimers(); });
// U13: dates are relative to the browser's today; pin it (midday in UTC+8 and UTC).
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-07T04:00:00.000Z')); });

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const space = '00000000-0000-4000-8000-0000000000ff';
const rows = [
  { id: id(1), kind: 'SETTLEMENT_ROUND_COMPLETED' as const, space_id: space, space_name: '週末露營', occurred_at: '2026-11-30T16:30:00.000Z' },
  { id: id(2), kind: 'POOLED_FUND_ARCHIVED' as const, space_id: null, space_name: '舊基金', occurred_at: '2026-11-20T02:00:00.000Z' },
  { id: id(3), kind: 'QUEST_BOARD_CLEARED' as const, space_id: null, space_name: null, occurred_at: '2026-11-10T02:00:00.000Z' },
];

describe('adventure log page', () => {
  it('lists each milestone with its 32 px icon, kind, chest and date, linking whole entries only to chests that can still be opened', () => {
    render(<AdventureLog initial={{ items: rows, next_cursor: null }} timeZone="Asia/Taipei" />);
    expect(screen.getByRole('heading', { level: 1, name: '冒險日誌' })).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      '結算完成 · 週末露營 · 12月1日', '基金封存 · 舊基金 · 11月20日', '任務板清空 · 11月10日']);
    // V16: the whole entry is the link to its chest.
    const link = within(items[0]).getByRole('link');
    expect(link).toHaveAttribute('href', `/app/spaces/${space}`);
    expect(link).toHaveTextContent('結算完成 · 週末露營 · 12月1日');
    expect(within(items[1]).queryByRole('link')).not.toBeInTheDocument();
    expect(within(items[2]).queryByRole('link')).not.toBeInTheDocument();
    expect(items.map((item) => new URL(item.querySelector('img')!.getAttribute('src')!, 'http://localhost').pathname)).toEqual([
      '/pixel-ui/v1/icons/ui/milestone-settlement-round.png', '/pixel-ui/v1/icons/ui/milestone-fund-archived.png',
      '/pixel-ui/v1/icons/ui/milestone-quest-board-cleared.png']);
    expect(items[0].querySelector('img')).toHaveAttribute('width', '32');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('starts with a link back to Home (V16)', () => {
    render(<AdventureLog initial={{ items: rows, next_cursor: null }} timeZone="UTC" />);
    const back = screen.getByRole('link', { name: '← 返回首頁' });
    expect(back).toHaveAttribute('href', '/app');
    expect(back.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('uses relative words for today and yesterday and keeps the year for other years (U13)', () => {
    const recent = [
      { ...rows[2], id: id(7), occurred_at: '2026-12-07T01:00:00.000Z' },
      { ...rows[2], id: id(8), occurred_at: '2026-12-06T01:00:00.000Z' },
      { ...rows[2], id: id(9), occurred_at: '2025-12-03T01:00:00.000Z' },
    ];
    render(<AdventureLog initial={{ items: recent, next_cursor: null }} timeZone="UTC" />);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '任務板清空 · 今天', '任務板清空 · 昨天', '任務板清空 · 2025年12月3日']);
    for (const date of document.querySelectorAll('time')) expect(date.closest('[data-iso-nowrap]')).not.toBeNull();
  });

  it('shows a single line without Mimiku when there are no milestones', () => {
    const { container } = render(<AdventureLog initial={{ items: [], next_cursor: null }} timeZone="UTC" />);
    expect(screen.getByText('還沒有里程碑。完成一輪結算、封存基金或清空任務板，這裡就會留下紀錄。')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(container.querySelectorAll('img')).toHaveLength(0);
  });

  it('loads more pages after the cursor and stops when there is none', async () => {
    vi.mocked(appFetch).mockResolvedValueOnce({ data: { items: [rows[2]], next_cursor: null } });
    render(<AdventureLog initial={{ items: rows.slice(0, 2), next_cursor: id(2) }} timeZone="UTC" />);
    await userEvent.click(screen.getByRole('button', { name: '載入更多' }));
    expect(appFetch).toHaveBeenCalledWith(`/api/app/me/milestones?cursor=${id(2)}`, { method: 'GET' });
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(3));
    expect(screen.queryByRole('button', { name: '載入更多' })).not.toBeInTheDocument();
  });

  it('keeps the loaded rows and offers the button again when a page fails', async () => {
    vi.mocked(appFetch).mockRejectedValueOnce(new Error('down'));
    render(<AdventureLog initial={{ items: rows.slice(0, 1), next_cursor: id(1) }} timeZone="UTC" />);
    await userEvent.click(screen.getByRole('button', { name: '載入更多' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('button', { name: '載入更多' })).toBeEnabled();
  });

  it('formats dates in the profile timezone and falls back to UTC', () => {
    expect(milestoneDate('2026-11-30T16:30:00.000Z', 'Asia/Taipei')).toBe('2026-12-01');
    expect(milestoneDate('2026-11-30T16:30:00.000Z', 'UTC')).toBe('2026-11-30');
    expect(milestoneDate('2026-11-30T16:30:00.000Z', 'Not/AZone')).toBe('2026-11-30');
  });

  it.each([['en', 'Quest board cleared · Nov 10', 'Adventure log'], ['ja', 'クエストボードをクリア · 11月10日', '冒険日誌']] as const)(
    'renders the %s catalog strings', (locale, row, title) => {
      const wrapper = ({ children }: { children: ReactNode }) => <IntlTestProvider locale={locale}>{children}</IntlTestProvider>;
      render(<AdventureLog initial={{ items: rows.slice(2), next_cursor: null }} timeZone="UTC" />, { wrapper });
      expect(screen.getByRole('listitem').textContent).toBe(row);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title);
    });
});
