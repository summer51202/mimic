import { act, cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Analysis, AnalysisEntries } from '@/shared/api/analysis-contracts';
import { analysisSchema } from '@/shared/api/analysis-contracts';
import { IntlTestProvider, render } from '@/test/render-with-intl';
import { AnalysisPage } from './analysis-page';
import type { AnalysisParams } from './analysis-params';
import { rememberedFor } from './currency-memory';

const calls = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => calls }));
const cookies = vi.fn<(value: string) => void>();
beforeEach(() => { cookies.mockReset(); vi.spyOn(document, 'cookie', 'set').mockImplementation(cookies); window.localStorage.clear(); Object.values(calls).forEach(call => call.mockReset()); });
afterEach(cleanup);

const id = (n: number) => `30000000-0000-4000-8000-00000000000${n}`;
function overview(change: Partial<Analysis> = {}): Analysis {
  return analysisSchema.parse({ period: 'month', scope: 'all', currency: 'TWD', currencies: ['TWD'],
    range: { start: '2026-12-01', end: '2026-12-31', days_elapsed: 23, current: true, today: '2026-12-23' },
    previous_range: { start: '2026-11-01', end: '2026-11-23' }, currency_counts: [{ currency: 'TWD', count: 41 }],
    summary: { total: '2130000', personal: '1430000', shared: '700000', previous_total: '2000000', count: 41 },
    categories: [
      { category_id: id(1), name: '飲食', personal_minor: '700000', shared_minor: '300000', previous_minor: '900000', system_key: 'category.food' },
      { category_id: id(2), name: '交通', personal_minor: '500000', shared_minor: '0', previous_minor: '500000', system_key: 'category.transportation' },
    ],
    trend: ['07', '08', '09', '10', '11', '12'].map((month, index) => ({ start: `2026-${month}-01`, amount_minor: String(index * 400000), categories: index ? [
      { category_id: id(1), system_key: 'category.food', amount_minor: String(index * 300000) }, { category_id: id(2), system_key: null, amount_minor: String(index * 100000) }] : [] })),
    days: Array.from({ length: 31 }, (_, index) => ({ date: `2026-12-${String(index + 1).padStart(2, '0')}`, amount_minor: index < 4 ? String((index + 1) * 10000) : '0', count: index < 4 ? 1 : 0 })),
    places: [{ name: '全聯', count: 6, amount_minor: '320000', has_shared: false }, { name: '家樂福', count: 2, amount_minor: '180000', has_shared: true }],
    pools: [{ space_id: id(3), name: '蜜月基金', amount_minor: '500000' }], deduped_count: 3, ...change });
}
const show = (data = overview(), entries: AnalysisEntries | null = null, params: AnalysisParams = { period: 'month', scope: 'all' }, locale?: 'en' | 'ja') =>
  render(<AnalysisPage data={data} entries={entries} params={params} userId={id(9)} />, locale ? { wrapper: ({ children }) => <IntlTestProvider locale={locale}>{children}</IntlTestProvider> } : undefined);
const query = (name: string | RegExp, scope: HTMLElement = document.body) =>
  Object.fromEntries(new URL(within(scope).getByRole('link', { name }).getAttribute('href')!, 'http://x').searchParams);

it('shows the total, how it compares, and both sources', () => {
  show();
  expect(screen.getByRole('heading', { level: 1, name: '花費分析' })).toBeVisible();
  expect(screen.getByTestId('analysis-total')).toHaveTextContent('21,300');
  expect(screen.getByTestId('analysis-compare')).toHaveTextContent(/1,300.*6\.5%/);
  expect(screen.getByText(/我的寶箱.*14,300/)).toBeVisible();
  expect(screen.getByText(/共同分攤.*7,000/)).toBeVisible();
  expect(screen.getByRole('heading', { name: '共同基金' })).toBeVisible();
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  expect(document.querySelector('[data-emphasis="primary"]')).toBeNull();
});

it('keeps every switch in the address', () => {
  show();
  expect(query('週')).toEqual({ period: 'week', anchor: '2026-12-23', scope: 'all' });
  expect(query('共同分攤')).toEqual({ period: 'month', anchor: '2026-12-01', scope: 'shared' });
  expect(query('上一期')).toEqual({ period: 'month', anchor: '2026-11-01', scope: 'all' });
  expect(screen.getByRole('button', { name: '下一期' })).toBeDisabled();
  expect(screen.getByRole('link', { name: '月' })).toHaveAttribute('aria-current', 'true');
  expect(screen.getByRole('link', { name: '全部' })).toHaveAttribute('aria-current', 'true');
});

it('moves on from a past period, and switches period from its first day', () => {
  show(overview({ range: { start: '2026-11-01', end: '2026-11-30', days_elapsed: 30, current: false, today: '2026-12-23' } }));
  expect(query('下一期')).toMatchObject({ anchor: '2026-12-01' });
  expect(query('年')).toMatchObject({ period: 'year', anchor: '2026-11-01' });
});

it('offers a currency only when there is a choice, and then keeps it', async () => {
  show(overview({ currencies: ['TWD', 'JPY'] }));
  expect(query('週')).not.toHaveProperty('currency');
  await userEvent.selectOptions(screen.getByRole('combobox', { name: '幣別' }), 'JPY');
  expect(calls.push).toHaveBeenCalledWith('/app/analysis?period=month&anchor=2026-12-01&scope=all&currency=JPY', { scroll: false });
  cleanup();
  show(overview({ currency: 'JPY', currencies: ['TWD', 'JPY'] }), null, { period: 'month', scope: 'all', currency: 'JPY' });
  // In another period the pick is only a preference; in the same one it stays the pick.
  expect(query('週')).toEqual({ period: 'week', anchor: '2026-12-23', scope: 'all', prefer: 'JPY' });
  expect(query('共同分攤')).toEqual({ period: 'month', anchor: '2026-12-01', scope: 'shared', currency: 'JPY' });
});

it('keeps the usual currency as a preference in every other address, and shows what the server chose', () => {
  const usual = (params?: AnalysisParams) => { cleanup(); render(<AnalysisPage data={overview({ currencies: ['JPY', 'TWD'] })} entries={null} params={params ?? { period: 'month', scope: 'all' }} userId={id(9)} remembered="JPY" />); };
  usual();
  expect(query('週')).toMatchObject({ prefer: 'JPY' });
  usual({ period: 'month', scope: 'all', prefer: 'TWD' });
  expect(query('週')).toMatchObject({ prefer: 'TWD' });
  expect(calls.replace).not.toHaveBeenCalled(); expect(calls.refresh).not.toHaveBeenCalled();
});

it.each([
  [undefined, '比上個月同期（1–23 日）多 $1,300（6.5%）', '比上週同期多', '比去年同期（1/1–12/23）多', '比前一個月多 $1,300（6.5%）', '12月至今'],
  ['en', 'NT$1,300 (6.5%) more than the same days last month (1–23)', 'more than the same days last week', 'more than the same days last year (Jan 1–Dec 23)', 'NT$1,300 (6.5%) more than the month before', 'Dec so far'],
  ['ja', '先月の同じ期間（1–23 日）より NT$1,300（6.5%）多い', '先週の同じ期間より', '昨年の同じ期間（1/1–12/23）より', '前の月より NT$1,300（6.5%）多い', '12月 途中'],
] as const)('says which days are compared (%s)', (locale, month, week, year, past, last) => {
  const text = (change: Partial<Analysis> = {}) => { cleanup(); show(overview(change), null, undefined, locale); return screen.getByTestId('analysis-compare').textContent; };
  expect(text()).toBe(month);
  expect(document.querySelector('.analysis-trend [data-last] b')).toHaveTextContent(last);
  expect(text({ period: 'week' })).toContain(week);
  expect(text({ period: 'year', previous_range: { start: '2025-01-01', end: '2025-12-23' } })).toContain(year);
  expect(text({ range: { ...overview().range, current: false } })).toBe(past);
  expect(document.querySelector('.analysis-trend [data-last] b')).not.toHaveTextContent(last);
});

it('leaves out the split for one source, and the pooled funds when there are none', () => {
  show(overview({ scope: 'personal', pools: [], deduped_count: 0 }));
  expect(document.querySelector('.analysis-split')).toBeNull();
  expect(screen.queryByRole('heading', { name: '共同基金' })).not.toBeInTheDocument();
  expect(document.querySelector('.analysis-note')).toBeNull();
});

it('says once that nothing was recorded, and still shows the trend', () => {
  show(overview({ summary: { total: '0', personal: '0', shared: '0', previous_total: '2000000', count: 0 }, categories: [], places: [], pools: [], deduped_count: 0 }));
  expect(screen.getByTestId('analysis-total')).toHaveTextContent('$0');
  expect(screen.getAllByText('這期還沒有帳目')).toHaveLength(1);
  expect(screen.queryByRole('heading', { name: '常去的地方' })).not.toBeInTheDocument();
  expect(document.querySelectorAll('.analysis-trend li')).toHaveLength(6);
});

it('reads the trend as text, with short numbers for the eye only', () => {
  show();
  expect(document.querySelector('.analysis-trend')).toHaveTextContent('12月至今20k');
  expect(document.querySelector('.analysis-hidden')).toHaveTextContent(/12月至今 .*20,000/);
});

it('opens a category as a list of its records, and closes it out of the address', async () => {
  show();
  await userEvent.click(screen.getByRole('button', { name: /^飲食/ }));
  expect(query(/看明細/)).toEqual({ period: 'month', anchor: '2026-12-01', scope: 'all', category: id(1) });
  cleanup();
  const entry = { occurred_on: '2026-12-03', correction_id: null, total_minor: null };
  show(overview(), { category: { id: id(1), name: '飲食' }, currency: 'TWD', truncated: false, entries: [
    { ...entry, kind: 'PERSONAL', space_id: id(4), expense_id: id(5), title: '午餐', amount_minor: '12000' },
    { ...entry, kind: 'SHARED', space_id: id(6), expense_id: id(7), title: '晚餐', amount_minor: '40000', total_minor: '100000' },
    { ...entry, kind: 'SHARED', space_id: id(6), expense_id: id(7), title: '晚餐', amount_minor: '-10000', total_minor: '-20000', correction_id: id(8) },
  ] }, { period: 'month', scope: 'all', category: id(1) });
  const dialog = screen.getByRole('dialog', { name: '飲食 · 2026 年 12 月' });
  expect(query(/午餐/, dialog)).toEqual({ space: id(4), month: '2026-12', expense: id(5) });
  const [shared, correction] = within(dialog).getAllByRole('link', { name: /晚餐/ });
  expect(shared).toHaveTextContent(/共同.*我的分攤 \$400／總額 \$1,000/);
  expect(shared).toHaveAttribute('href', `/app/spaces/${id(6)}?task=SHARED_EXPENSE:${id(7)}`);
  expect(correction).toHaveTextContent('更正');
  await userEvent.click(within(dialog).getByRole('button', { name: '關閉' }));
  expect(calls.replace).toHaveBeenCalledWith('/app/analysis?period=month&anchor=2026-12-01&scope=all', { scroll: false });
});

it('reads the page again after an entry was opened from it', async () => {
  const open = overview();
  const entries: AnalysisEntries = { category: { id: id(1), name: '飲食' }, currency: 'TWD', truncated: false, entries: [
    { kind: 'PERSONAL', space_id: id(4), expense_id: id(5), title: '午餐', amount_minor: '12000', occurred_on: '2026-12-03', correction_id: null, total_minor: null }] };
  show(open, entries);
  expect(calls.refresh).not.toHaveBeenCalled();
  const link = screen.getByRole('link', { name: /午餐/ });
  link.addEventListener('click', event => event.preventDefault());
  await userEvent.click(link);
  cleanup();
  show(open, entries);
  expect(calls.refresh).toHaveBeenCalledTimes(1);
});

it('says what was spent most on and what changed, and nothing for an empty period', () => {
  show();
  expect(screen.getByTestId('analysis-insight')).toHaveTextContent('花最多的是飲食。飲食比上個月同期（1–23 日）多 $1,000。');
  cleanup();
  const [food, ride] = overview().categories;
  show(overview({ categories: [food, { ...ride, previous_minor: '700000' }] }), null, undefined, 'en');
  expect(screen.getByTestId('analysis-insight')).toHaveTextContent('Most went to 飲食. 飲食 is up NT$1,000 from the same days last month (1–23); 交通 is down NT$2,000.');
  cleanup();
  show(overview({ summary: { total: '0', personal: '0', shared: '0', previous_total: '0', count: 0 }, categories: [] }));
  expect(screen.queryByTestId('analysis-insight')).not.toBeInTheDocument();
});

it('marks where the period before was, and opens one category at a time', async () => {
  show();
  expect(screen.getByText('黑線＝上個月同期（1–23 日）')).toBeVisible();
  // The longest amount of either period fills the bar.
  expect([...document.querySelectorAll<HTMLElement>('.analysis-bar__previous')].map(mark => mark.style.left)).toEqual(['90%', '50%']);
  const [food, ride] = [/^飲食/, /^交通/].map(name => screen.getByRole('button', { name }));
  await userEvent.click(food);
  expect(food).toHaveAttribute('aria-expanded', 'true');
  const panel = document.getElementById(food.getAttribute('aria-controls')!)!;
  expect(panel).toHaveTextContent('最近 6 個月・平均 $7,500');
  expect(panel.querySelectorAll('.analysis-history li')).toHaveLength(6);
  await userEvent.click(ride);
  expect(food).toHaveAttribute('aria-expanded', 'false');
  expect(panel).not.toBeVisible();
  expect(screen.getAllByRole('link', { name: /看明細/ })).toHaveLength(1);
  await userEvent.click(ride);
  expect(screen.queryByRole('link', { name: /看明細/ })).not.toBeInTheDocument();
});

it('stacks each trend bar by category and names its parts on focus', async () => {
  render(<AnalysisPage data={overview()} entries={null} params={{ period: 'month', scope: 'all' }} names={{ [id(1)]: '飲食' }} />);
  const last = screen.getByRole('button', { name: '12月至今 $20,000、飲食 $15,000、其他 $5,000' });
  expect([...last.querySelectorAll<HTMLElement>('.analysis-stack span')].map(part => part.style.background)).toEqual(['rgb(224, 116, 43)', 'rgb(168, 155, 138)']);
  expect(last.closest('li')).toHaveAttribute('data-running', 'true');
  await userEvent.hover(last);
  expect(document.querySelector('.analysis-tip')).toHaveTextContent('12月至今 $20,000飲食 $15,000其他 $5,000');
  await userEvent.keyboard('{Escape}');
  expect(document.querySelector('.analysis-tip')).toBeNull();
  await userEvent.click(last);
  expect(document.querySelector('.analysis-tip')).not.toBeNull();
  await userEvent.click(screen.getByRole('heading', { level: 1 }));
  expect(document.querySelector('.analysis-tip')).toBeNull();
});

it('draws a day per cell, darker with more spending, that the arrow keys walk', async () => {
  show();
  expect(screen.getByText('23 天裡有 4 天有支出')).toBeVisible();
  const cells = [...document.querySelectorAll<HTMLButtonElement>('.analysis-day button')];
  expect(cells).toHaveLength(31);
  expect(cells.slice(0, 5).map(cell => cell.dataset.level)).toEqual(['1', '2', '3', '4', '0']);
  // 1 December 2026 is a Tuesday: second column from Monday, third from Sunday.
  expect(cells[0].parentElement!.style.gridColumnStart).toBe('2');
  expect(cells[0]).toHaveAccessibleName('12/1（週二）：$100');
  expect(cells[22]).toHaveAttribute('aria-current', 'date');
  expect(cells[23]).toHaveAttribute('data-future', 'true');
  expect(cells.filter(cell => cell.tabIndex === 0)).toEqual([cells[22]]);
  cells[22].focus();
  await userEvent.keyboard('{ArrowUp}{ArrowLeft}');
  expect(cells[14]).toHaveFocus();
  expect(cells.filter(cell => cell.tabIndex === 0)).toEqual([cells[14]]);
  expect(document.querySelector('.analysis-tip')).toHaveTextContent(/沒有支出/);
  await userEvent.keyboard('{Home}{ArrowLeft}');
  expect(cells[0]).toHaveFocus();
  cleanup();
  show(overview(), null, undefined, 'en');
  expect(document.querySelector<HTMLElement>('.analysis-day')!.style.gridColumnStart).toBe('3');
  cleanup();
  show(overview({ period: 'year', days: [] }));
  expect(document.querySelector('.analysis-days')).toBeNull();
});

const conversion = (change: Partial<NonNullable<Analysis['conversion']>> = {}): Analysis['conversion'] => ({ approximate: true, main_currency: 'TWD', source: 'FAWAZ', converted_count: 5, pending_dates: 0,
  unconverted: { count: 0, by_currency: [] }, oldest_rate_date: '2026-12-01', newest_rate_date: '2026-12-23', ...change });
const mixed = (change: Partial<Analysis> = {}) => overview({ currencies: ['JPY', 'TWD'], currency_counts: [{ currency: 'JPY', count: 3 }, { currency: 'TWD', count: 38 }], conversion: conversion(), ...change });
const showMain = (data: Analysis, params: AnalysisParams = { period: 'month', scope: 'all' }, entries: AnalysisEntries | null = null) =>
  render(<AnalysisPage data={data} entries={entries} params={params} userId={id(9)} mainCurrency="TWD" />);

it('says that converted amounts are approximate, and what they rest on', async () => {
  showMain(mixed());
  expect(screen.getByTestId('analysis-total')).toHaveTextContent(/^約 \$21,300$/);
  expect(screen.getByText('外幣依每筆支出當天的市場參考匯率換算，僅供參考')).toBeVisible();
  expect(screen.queryByTestId('analysis-unconverted')).not.toBeInTheDocument();
  expect(screen.getByTestId('analysis-insight')).toHaveTextContent('花最多的是飲食。飲食比上個月同期（1–23 日）多 $1,000。');
  expect(document.querySelectorAll<HTMLElement>('.analysis-day button')[0]).toHaveAccessibleName('12/1（週二）：約 $100');
  const last = screen.getByRole('button', { name: /^12月至今 約 \$20,000、飲食 約 \$15,000/ });
  // The short number under the bar stays as it was.
  expect(last).toHaveTextContent('20k');
  await userEvent.click(screen.getByRole('button', { name: /^飲食.*約 \$10,000/ }));
  expect(screen.getByText('最近 6 個月・平均 約 $7,500')).toBeVisible();
  const menu = screen.getByRole('combobox', { name: '幣別' });
  expect(menu).toHaveValue('CONVERTED');
  expect(within(menu).getAllByRole('option').map(option => option.textContent)).toEqual(['全部換算成 TWD（約）', 'JPY', 'TWD']);
});

it('says how much was left out, in its own currency', () => {
  const left = conversion({ unconverted: { count: 2, by_currency: [{ currency: 'KWD', amount: '5000' }, { currency: 'ZAR', amount: '120000' }] } });
  showMain(mixed({ conversion: left }));
  expect(screen.getByTestId('analysis-unconverted').textContent!.replaceAll('\u00a0', ' ')).toBe('另有 2 筆無法換算，沒有算進去（KWD 5、ZAR 1,200）');
  cleanup();
  show(mixed({ conversion: left }), null, undefined, 'en');
  expect(screen.getByTestId('analysis-unconverted').textContent!.replaceAll('\u00a0', ' ')).toBe("2 more can't be converted and are left out (KWD 5, ZAR 1,200)");
  expect(screen.getByTestId('analysis-total')).toHaveTextContent('≈ NT$21,300');
});

it('offers one currency when there are no rates at all, but not for a currency or a time without any', () => {
  const none = (currency: string) => mixed({ conversion: conversion({ converted_count: 0, oldest_rate_date: null, newest_rate_date: null, unconverted: { count: 3, by_currency: [{ currency, amount: '5000' }] } }) });
  showMain(none('JPY'));
  expect(screen.getByText('現在拿不到匯率，請稍後再試')).toBeVisible();
  expect(screen.queryByTestId('analysis-total')).not.toBeInTheDocument();
  expect(query('改看單一幣別')).toEqual({ period: 'month', anchor: '2026-12-01', scope: 'all', currency: 'TWD' });
  expect(screen.getByRole('combobox', { name: '幣別' })).toHaveValue('CONVERTED');
  cleanup();
  showMain(none('ZWL'));
  expect(screen.getByTestId('analysis-total')).toBeVisible();
  cleanup();
  showMain({ ...none('JPY'), range: { start: '2024-02-01', end: '2024-02-29', days_elapsed: 29, current: false, today: '2026-12-23' } });
  expect(screen.getByTestId('analysis-total')).toBeVisible();
});

it('remembers the picked currency in a cookie, for this reader only', async () => {
  const yen = mixed({ conversion: undefined, currency: 'JPY' });
  showMain(yen, { period: 'month', scope: 'all', currency: 'JPY' });
  await userEvent.selectOptions(screen.getByRole('combobox', { name: '幣別' }), 'CONVERTED');
  // Its path is /app, where this test is not.
  expect(cookies).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^mimic\\.analysis\\.currency=${id(9)}\\.CONVERTED; Max-Age=31536000; Path=/app; SameSite=Lax$`)));
  expect(calls.push).toHaveBeenCalledWith('/app/analysis?period=month&anchor=2026-12-01&scope=all&currency=CONVERTED', { scroll: false });
  cleanup();
  show(yen);
  expect(screen.queryByRole('option', { name: /換算/ })).not.toBeInTheDocument();
  expect(rememberedFor(id(9), `${id(9)}.JPY`)).toBe('JPY');
  for (const [reader, cookie] of [[id(8), `${id(9)}.JPY`], [null, `${id(9)}.JPY`], [id(9), `${id(9)}.yen`], [id(9), id(9)], [id(9), undefined]] as const) expect(rememberedFor(reader, cookie)).toBeNull();
});

it('moves a currency remembered in localStorage to the cookie, and loads again only when that changes the page', () => {
  const key = `mimic.analysis.currency.${id(9)}`;
  const enter = (stored: string, params?: AnalysisParams, remembered: string | null = null) => {
    cleanup(); calls.refresh.mockReset(); cookies.mockReset(); window.localStorage.setItem(key, stored);
    render(<AnalysisPage data={mixed()} entries={null} params={params ?? { period: 'month', scope: 'all' }} userId={id(9)} mainCurrency="TWD" remembered={remembered} />);
    expect(window.localStorage.getItem(key)).toBeNull();
    return [cookies.mock.calls.length, calls.refresh.mock.calls.length];
  };
  expect(enter('JPY')).toEqual([1, 1]);
  expect(enter('CONVERTED')).toEqual([1, 0]);
  expect(enter('JPY', { period: 'month', scope: 'all', currency: 'CONVERTED' })).toEqual([1, 0]);
  expect(enter('JPY', undefined, 'TWD')).toEqual([0, 0]);
  expect(enter('nonsense')).toEqual([0, 0]);
});

it('looks again by itself while rates are coming in, three times at most', () => {
  vi.useFakeTimers();
  try {
    const page = (data: Analysis) => <AnalysisPage data={data} entries={null} params={{ period: 'month', scope: 'all' }} userId={id(9)} mainCurrency="TWD" />;
    const coming = () => mixed({ conversion: conversion({ pending_dates: 7 }) });
    const { rerender } = render(page(coming()));
    expect(screen.getByTestId('analysis-pending')).toHaveTextContent('還在取得部分匯率，數字可能再變動');
    act(() => { vi.advanceTimersByTime(2900); }); expect(calls.refresh).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(200); }); expect(calls.refresh).toHaveBeenCalledTimes(1);
    for (let look = 0; look < 5; look += 1) { rerender(page(coming())); act(() => { vi.advanceTimersByTime(3100); }); }
    expect(calls.refresh).toHaveBeenCalledTimes(3);
    rerender(page(mixed())); expect(screen.queryByTestId('analysis-pending')).not.toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(10_000); }); expect(calls.refresh).toHaveBeenCalledTimes(3);
  } finally { vi.useRealTimers(); }
});

it('loads again when a record is changed while the page is open', () => {
  show();
  expect(calls.refresh).not.toHaveBeenCalled();
  act(() => { window.dispatchEvent(new Event('mimic:records-changed')); });
  expect(calls.refresh).toHaveBeenCalledTimes(1);
  cleanup(); window.dispatchEvent(new Event('mimic:records-changed'));
  expect(calls.refresh).toHaveBeenCalledTimes(1);
});

it('shows converted amounts in whole units, and says which bars leave something out', () => {
  const data = mixed({ summary: { total: '1364062', personal: '1364062', shared: '0', previous_total: '1364030', count: 5 } });
  showMain({ ...data, trend: data.trend.map((item, index) => ({ ...item, unconverted_count: index === 1 ? 2 : 0 })) });
  expect(screen.getByTestId('analysis-total')).toHaveTextContent(/^約 \$13,641$/);
  expect(screen.getByTestId('analysis-compare')).not.toHaveTextContent('.');
  expect(document.querySelector('.analysis-page')!.textContent).not.toMatch(/約 [^ ]*\d\.\d/);
  expect(screen.getByRole('button', { name: /^8月 .*另有 2 筆無法換算$/ })).toBeVisible();
  expect(screen.getAllByRole('button', { name: /無法換算/ })).toHaveLength(1);
});

it('lists converted entries in their own currency, with the converted amount beside it', () => {
  const entry = { kind: 'PERSONAL' as const, space_id: id(4), occurred_on: '2026-12-03', correction_id: null, total_minor: null };
  showMain(mixed(), { period: 'month', scope: 'all', currency: 'CONVERTED', category: id(1) }, { category: { id: id(1), name: '飲食' }, currency: 'TWD', truncated: false, conversion: conversion(), entries: [
    { ...entry, expense_id: id(5), title: '拉麵', amount_minor: '1000', currency: 'JPY', converted_minor: '20010' },
    { ...entry, expense_id: id(6), title: '便當', amount_minor: '12000', currency: 'TWD', converted_minor: null }] });
  expect(screen.getByRole('link', { name: /拉麵/ }).textContent).toMatch(/1,000 ≈ \$200$/);
  expect(screen.getByRole('link', { name: /便當/ })).toHaveTextContent(/便當 \$120$/);
  expect(query('週')).toMatchObject({ prefer: 'CONVERTED' });
});
