import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { appFetch } from '@/shared/api/app-fetch';
import { resetTurns } from '@/shared/buddy/buddy-lines';
import { setBuddyShown } from '@/shared/buddy/buddy-settings';
import { render } from '@/test/render-with-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from './home-page';
import { homeContextCookie } from './home-context';
import { celebrationDeferredAttribute } from '../milestones/milestone-signal';

vi.mock('@/shared/api/app-fetch', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/app-fetch')>()),
  appFetch: vi.fn(),
}));
afterEach(() => { cleanup(); vi.mocked(appFetch).mockReset(); });
const id = '00000000-0000-4000-8000-000000000001';
const response = { context: { kind: 'PERSONAL' as const }, generated_at: '2026-09-12T00:00:00.000Z', task_count: 2,
  cards: [{ access: 'PARTICIPANT' as const, id, name: '日常', mode: 'PERSONAL_EXPENSES' as const, currency: 'TWD' as const,
    status: 'ACTIVE' as const, month: '2026-09', spending_minor: '9007199254740993', recent_categories: [], recent_activity: [], latest_recorded: null }] };

describe('P6 home', () => {
  it('renders mode-specific meaning without a universal balance', () => {
    render(<HomePage data={response} groups={[]} openQuick={false} />);
    expect(screen.getByRole('heading', { name: '我的寶箱' })).toBeInTheDocument();
    expect(screen.getByText('本月支出')).toBeInTheDocument();
    expect(screen.queryByText(/總餘額|跨寶箱/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /2 個待辦/ })).toHaveAttribute('href', '/app/tasks');
  });

  it('does not render an empty task panel', () => {
    render(<HomePage data={{ ...response, task_count: 0 }} groups={[]} openQuick={false} />);
    expect(screen.queryByRole('link', { name: /待辦/ })).not.toBeInTheDocument();
  });

  it('links the adventure log under the quests, with or without open tasks (Phase milestones §5.2)', () => {
    for (const task_count of [2, 0]) {
      const { container } = render(<HomePage data={{ ...response, task_count }} groups={[]} openQuick={false} />);
      const links = [...container.querySelector('.home-adventure')!.querySelectorAll('a')];
      expect(links.at(-1)).toHaveTextContent('冒險日誌 →');
      expect(links.at(-1)).toHaveAttribute('href', '/app/adventure-log');
      cleanup();
    }
  });
});

describe('Phase Avatar on Home', () => {
  const avatarLayers = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-layer="avatar"]')];

  it('renders no character and no prompt without a class or with an older API', () => {
    const { container } = render(<HomePage data={response} groups={[]} openQuick={false} />);
    expect(avatarLayers(container)).toEqual([]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    cleanup();
    const dismissed = render(<HomePage avatar={{ avatarClass: null, prompt: false }} data={response} groups={[]} openQuick={false} />);
    expect(avatarLayers(dismissed.container)).toEqual([]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stands the chosen class in both scene variants, hidden from assistive tech', () => {
    const { container } = render(<HomePage avatar={{ avatarClass: 'bard', prompt: false }} data={response} groups={[]} openQuick={false} />);
    const layers = avatarLayers(container);
    expect(layers.map((layer) => layer.closest('[data-home-scene]')?.getAttribute('data-home-scene'))).toEqual(['desktop', 'phone']);
    for (const [index, layer] of layers.entries()) {
      expect(layer.dataset.avatarClass).toBe('bard');
      expect(layer.style.backgroundImage).toBe('');
      const sheets = layer.querySelectorAll<HTMLElement>('[data-home-sheet="avatar"]');
      expect(sheets).toHaveLength(1);
      expect(sheets[0].style.backgroundImage).toContain(`/pixel-ui/v1/motion/avatar-bard-${index ? 'phone' : 'desktop'}.png`);
      expect(sheets[0].style.getPropertyValue('--sheet-frames')).toBe('7');
      expect(layer.closest('[aria-hidden="true"]')).not.toBeNull();
    }
    // layout.json phone cell: 104 x 128 with the feet (52, 125) on ground [96, 366], depth 366.
    expect(layers[1].style.getPropertyValue('--layer-x')).toBe('44');
    expect(layers[1].style.getPropertyValue('--layer-y')).toBe('241');
    expect(layers[1].style.getPropertyValue('--layer-width')).toBe('104');
    expect(layers[1].style.getPropertyValue('--layer-height')).toBe('128');
    expect(layers[1].style.zIndex).toBe('366');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks once, then shows the chosen class', async () => {
    const user = userEvent.setup();
    vi.mocked(appFetch).mockResolvedValueOnce({ data: { avatar_class: 'warrior' } });
    const { container } = render(<HomePage avatar={{ avatarClass: null, prompt: true }} data={response} groups={[]} openQuick={false} />);

    expect(screen.getByRole('dialog', { name: '選擇你的職業' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '戰士' }));
    await user.click(screen.getByRole('button', { name: '決定' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(avatarLayers(container).map((layer) => layer.dataset.avatarClass)).toEqual(['warrior', 'warrior']);
  });

  it('closes on 之後再說 without a character', async () => {
    const user = userEvent.setup();
    vi.mocked(appFetch).mockResolvedValueOnce({ data: { avatar_class: null, avatar_prompt_dismissed: true } });
    const { container } = render(<HomePage avatar={{ avatarClass: null, prompt: true }} data={response} groups={[]} openQuick={false} />);

    await user.click(screen.getByRole('button', { name: '之後再說' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(avatarLayers(container)).toEqual([]);
  });
});

describe('Phase Avatar motion on Home', () => {
  function stubMatchMedia(reduced: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reduced : false,
      media: query, addEventListener: () => {}, removeEventListener: () => {},
    }));
  }
  const frame = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('[data-home-scene="phone"] [data-home-sheet="avatar"]')!.style.getPropertyValue('--frame');
  const frames = (container: HTMLElement, ms: number) => {
    const seen = new Set<string>();
    for (let t = 0; t < ms; t += 16) { vi.advanceTimersByTime(16); seen.add(frame(container)); }
    return seen;
  };
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  });

  it('animates the chosen class and stops on a hidden page', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    stubMatchMedia(false);
    const { container } = render(<HomePage avatar={{ avatarClass: 'mage', prompt: false }} data={response} groups={[]} openQuick={false} />);
    expect(frames(container, 20_000)).toEqual(new Set(['0', '1', '2', '3', '4', '5', '6']));
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(frame(container)).toBe('0');
    expect(frames(container, 20_000)).toEqual(new Set(['0']));
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(frames(container, 2_000)).toEqual(new Set(['0', '1']));
  });

  it('holds frame 0 under prefers-reduced-motion', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    stubMatchMedia(true);
    const { container } = render(<HomePage avatar={{ avatarClass: 'bard', prompt: false }} data={response} groups={[]} openQuick={false} />);
    expect(frames(container, 30_000)).toEqual(new Set(['0']));
  });
});

describe('UX track 2 on Home', () => {
  const group = { id: '00000000-0000-4000-8000-0000000000a1', name: '室友', group_type: 'FRIENDS', default_currency: 'TWD', status: 'active' };
  const pooled = (n: number, timing: 'UPCOMING' | 'DUE' | 'OVERDUE') => ({ access: 'PARTICIPANT' as const, id: `00000000-0000-4000-8000-00000000010${n}`,
    name: `基金${n}`, mode: 'POOLED_FUND' as const, currency: 'TWD' as const, status: 'ACTIVE' as const, recent_activity: [], latest_recorded: null,
    book_balance_minor: '1000', pending_reimbursement_minor: '0', available_balance_minor: '1000', shortfall_minor: '0',
    next_occurrence: { id: `00000000-0000-4000-8000-00000000020${n}`, due_on: timing === 'OVERDUE' ? '2026-12-01' : '2026-12-07', amount_minor: '500', timing } });
  const governance = (n: number) => ({ access: 'GOVERNANCE' as const, id: `00000000-0000-4000-8000-00000000030${n}`, name: `別人的${n}`,
    mode: 'SHARED_EXPENSES' as const, status: 'ACTIVE' as const });
  const groupHome = (cards: object[]) => ({ ...response, context: { kind: 'GROUP' as const, id: group.id, name: group.name }, cards }) as never;
  const cookie = () => document.cookie.split(';').map((entry) => entry.trim()).find((entry) => entry.startsWith(`${homeContextCookie}=`))?.split('=')[1];

  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-07T04:00:00.000Z')); });
  afterEach(() => {
    vi.useRealTimers();
    document.cookie = `${homeContextCookie}=; Max-Age=0; Path=/`;
    document.documentElement.removeAttribute(celebrationDeferredAttribute);
  });

  it('puts the context tabs above the scene (V2)', () => {
    const { container } = render(<HomePage data={response} groups={[group]} openQuick={false} />);
    const tabs = screen.getByRole('navigation', { name: '切換財務情境' });
    expect(tabs).toHaveClass('space-home-contexts');
    expect(tabs.compareDocumentPosition(container.querySelector('[data-home-content]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector('.space-home')!.firstElementChild).toBe(tabs);
  });

  it('remembers the context shown and the one chosen, personal included (V2)', async () => {
    const user = userEvent.setup({ advanceTimers: () => undefined });
    const view = render(<HomePage data={groupHome([])} groups={[group]} openQuick={false} />);
    expect(cookie()).toBe(group.id);
    view.unmount();
    render(<HomePage data={response} groups={[group]} openQuick={false} />);
    expect(cookie()).toBe('personal');
    document.cookie = `${homeContextCookie}=x; Path=/`;
    await user.click(screen.getByRole('link', { name: '我的寶箱' }));
    expect(cookie()).toBe('personal');
    await user.click(screen.getByRole('link', { name: '室友' }));
    expect(cookie()).toBe(group.id);
  });

  it('marks an overdue next contribution with the overdue sentence and style (V10)', () => {
    render(<HomePage data={groupHome([pooled(1, 'OVERDUE'), pooled(2, 'DUE')])} groups={[group]} openQuick={false} />);
    const overdue = screen.getByRole('link', { name: /基金1/ });
    expect(overdue).toHaveClass('space-card--overdue');
    const sentence = overdue.querySelector('.space-card__overdue')!;
    expect(sentence.textContent).toMatch(/^投入已逾期 12月1日 · /);
    expect(overdue).not.toHaveTextContent('下次投入');
    const due = screen.getByRole('link', { name: /基金2/ });
    expect(due).not.toHaveClass('space-card--overdue');
    expect(due.textContent).toMatch(/下次投入 今天 · /);
  });

  it('collapses chests the reader only governs into one row to the party page (U15)', () => {
    render(<HomePage data={groupHome([governance(1), pooled(1, 'DUE'), governance(2)])} groups={[group]} openQuick={false} />);
    expect(screen.queryByText('別人的1')).not.toBeInTheDocument();
    expect(screen.queryByText(/你不是這個寶箱的參與者/)).not.toBeInTheDocument();
    const row = screen.getByRole('link', { name: '還有 2 個你沒參與的寶箱 →' });
    expect(row).toHaveAttribute('href', `/app/groups/${group.id}`);
    expect(screen.getAllByRole('link').filter((link) => link.classList.contains('space-home-governance'))).toHaveLength(1);
    // After the participant cards.
    expect(screen.getByRole('link', { name: /基金1/ }).compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('orders the chest cards with the ones needing attention first (V3)', () => {
    render(<HomePage data={groupHome([pooled(2, 'DUE'), pooled(1, 'OVERDUE')])} groups={[group]} openQuick={false} />);
    expect([...document.querySelectorAll('.space-card h2')].map((heading) => heading.textContent)).toEqual(['基金1', '基金2']);
  });

  it('shows no as-of time, and a description only in a group (look unify §5.2)', () => {
    const { unmount } = render(<HomePage data={response} groups={[]} openQuick={false} />);
    expect(document.body.textContent).not.toMatch(/狀態時間/);
    expect(document.querySelector('.space-home-description')).toBeNull();
    unmount();
    render(<HomePage data={groupHome([pooled(1, 'DUE')])} groups={[group]} openQuick={false} />);
    expect(document.querySelector('.space-home-description')).not.toBeNull();
  });

  it('holds celebrations while the class picker is shown (V7)', () => {
    render(<HomePage avatar={{ avatarClass: null, prompt: true }} data={response} groups={[]} openQuick={false} />);
    expect(document.documentElement.hasAttribute(celebrationDeferredAttribute)).toBe(true);
  });

  it('does not hold celebrations without the class picker (V7)', () => {
    render(<HomePage avatar={{ avatarClass: 'bard', prompt: false }} data={response} groups={[]} openQuick={false} />);
    expect(document.documentElement.hasAttribute(celebrationDeferredAttribute)).toBe(false);
  });
});


describe('Mimiku in the home scene', () => {
  const today = new Intl.DateTimeFormat('en-CA').format(new Date()); // The browser's own day, as the page reads it.
  const lunch = { id: 'l', title: '午餐', occurred_on: today, amount_minor: '12000' };
  const show = () => {
    const { container } = render(<HomePage data={{ ...response, cards: [{ ...response.cards[0], recent_activity: [lunch] as never }] }} groups={[]} openQuick={false} />);
    return { container, mimiku: container.querySelector<HTMLElement>('[data-layer="mimiku"]')!, speech: container.ownerDocument.querySelector<HTMLElement>('[data-mimiku-speech]')! };
  };
  beforeEach(() => { localStorage.clear(); resetTurns(); });
  afterEach(() => { setBuddyShown(true); });

  it('says one sentence after the other when tapped', () => {
    const { mimiku, speech } = show();
    expect(speech).toHaveAttribute('role', 'status');
    expect(speech).toHaveTextContent(/^$/);
    fireEvent.click(mimiku);
    expect(speech).toHaveTextContent('有 2 件任務在等你');
    fireEvent.click(mimiku);
    expect(speech).toHaveTextContent('今天記了 1 筆');
  });

  it('is silent while a dialog is open, and when Mimiku is switched off', async () => {
    const { mimiku, speech } = show();
    fireEvent.click(mimiku);
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.setAttribute('open', '');
    await waitFor(() => expect(speech).toHaveTextContent(/^$/));
    fireEvent.click(mimiku);
    expect(speech).toHaveTextContent(/^$/);
    dialog.remove();
    setBuddyShown(false);
    fireEvent.click(mimiku);
    expect(speech).toHaveTextContent(/^$/);
  });
});
