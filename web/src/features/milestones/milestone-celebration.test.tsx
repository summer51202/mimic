import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appFetch } from '@/shared/api/app-fetch';
import { render } from '@/test/render-with-intl';
import timing from '../../../public/pixel-ui/v1/motion/motion-timing.json';
import { MilestoneCelebration } from './milestone-celebration';
import { HomePage } from '../home/home-page';
import { celebrationAttribute, celebrationDeferredAttribute, celebrationEvent, homePrimaryEndEvent, requestMilestoneCheck } from './milestone-signal';

let pathname = '/app';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/shared/api/app-fetch', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/shared/api/app-fetch')>()),
  appFetch: vi.fn(),
}));

const ids = ['00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000a3'];
const spaceId = '00000000-0000-4000-8000-0000000000b1';
const settlement = (id = ids[0]) => ({ id, kind: 'SETTLEMENT_ROUND_COMPLETED', space_id: spaceId, space_name: '週末露營',
  occurred_at: '2026-11-30T10:00:00.000Z' });
const quest = (id = ids[1]) => ({ id, kind: 'QUEST_BOARD_CLEARED', space_id: null, space_name: null, occurred_at: '2026-12-01T10:00:00.000Z' });
const archived = (id = ids[2]) => ({ id, kind: 'POOLED_FUND_ARCHIVED', space_id: null, space_name: '舊基金', occurred_at: '2026-12-01T11:00:00.000Z' });

const fetchMock = vi.fn();
function respond(body: unknown, status = 200) {
  fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
}
function pending(items: object[], total = items.length) {
  respond({ data: { items, total } });
}
function media(matches: Record<string, boolean>) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches[query] ?? false, media: query,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }));
}
const online = (value: boolean) => Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value });
// Sprite sheets "load" at once in tests.
class InstantImage {
  onload: (() => void) | null = null;
  set src(_value: string) { queueMicrotask(() => this.onload?.()); }
}

beforeEach(() => {
  pathname = '/app';
  sessionStorage.clear();
  online(true);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('Image', InstantImage);
  vi.mocked(appFetch).mockResolvedValue({ data: { celebrated_ids: [] } });
});
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.mocked(appFetch).mockReset();
  vi.unstubAllGlobals();
  document.documentElement.removeAttribute(celebrationAttribute);
});

const dialog = () => screen.findByRole('dialog');

describe('milestone celebration overlay', () => {
  it('reads pending after mount and shows the oldest milestone as an accessible full-screen dialog', async () => {
    pending([settlement()]);
    render(<MilestoneCelebration />);
    const overlay = await dialog();
    expect(fetchMock).toHaveBeenCalledWith('/api/app/me/milestones/pending', expect.objectContaining({ cache: 'no-store' }));
    expect(overlay).toHaveAttribute('aria-modal', 'true');
    expect(overlay).toHaveAccessibleName('結算完成！');
    expect(overlay).toHaveAccessibleDescription('週末露營 的這一輪結算，大家都結清了。');
    expect(screen.getByRole('button', { name: '繼續冒險' })).toHaveFocus();
    expect(screen.getByRole('button', { name: '略過' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '查看冒險日誌' })).toHaveAttribute('href', '/app/adventure-log');
    expect(screen.queryByText(/還有/)).not.toBeInTheDocument();
    const icon = overlay.querySelector('img')!;
    expect(icon).toHaveAttribute('src', '/pixel-ui/v1/icons/ui/milestone-settlement-round.png');
    expect([icon.getAttribute('width'), icon.getAttribute('height')]).toEqual(['96', '96']);
    // No amount anywhere (spec decision 1).
    expect(overlay.textContent).not.toMatch(/\d/);
  });

  it('shows only the oldest of several, says how many more, and marks everything fetched when closed', async () => {
    pending([quest(), settlement(ids[0]), archived()], 4);
    render(<MilestoneCelebration />);
    const overlay = await dialog();
    expect(overlay).toHaveAccessibleName('任務板清空了！');
    expect(overlay).toHaveAccessibleDescription('任務板清空了，今天可以在營火旁好好休息。');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('link', { name: '還有 3 個新的里程碑' })).toHaveAttribute('href', '/app/adventure-log');
    await userEvent.click(screen.getByRole('button', { name: '繼續冒險' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(appFetch).toHaveBeenCalledWith('/api/app/me/milestones/celebrated', { method: 'POST', body: JSON.stringify({ ids: [ids[1], ids[0], ids[2]] }) });
  });

  it('closes with Skip, Escape, the backdrop and the log links, but not with a click on the paper', async () => {
    const closers: Array<[string, () => Promise<void> | void]> = [
      ['skip', () => userEvent.click(screen.getByRole('button', { name: '略過' }))],
      ['escape', () => { fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); }],
      ['backdrop', () => { fireEvent.click(screen.getByRole('dialog')); }],
      ['log', () => userEvent.click(screen.getByRole('link', { name: '查看冒險日誌' }))],
    ];
    for (const [index, [name, closeIt]] of closers.entries()) {
      sessionStorage.clear();
      pending([settlement(`00000000-0000-4000-8000-00000000010${index}`)]);
      render(<MilestoneCelebration />);
      await dialog();
      fireEvent.click(screen.getByRole('heading', { name: '結算完成！' }));
      expect(screen.getByRole('dialog'), name).toBeInTheDocument();
      await closeIt();
      expect(screen.queryByRole('dialog'), name).not.toBeInTheDocument();
      cleanup();
    }
    expect(appFetch).toHaveBeenCalledTimes(4);
  });

  it('keeps focus inside the dialog and returns it to where it was', async () => {
    const outside = document.createElement('button');
    outside.textContent = 'outside';
    document.body.append(outside);
    outside.focus();
    pending([settlement()], 2);
    render(<MilestoneCelebration />);
    const overlay = await dialog();
    const focusables = [...overlay.querySelectorAll<HTMLElement>('*')].filter((element) => element.matches('a[href], button'));
    expect(focusables.map((element) => element.textContent)).toEqual(['略過', '還有 1 個新的里程碑', '繼續冒險', '查看冒險日誌']);
    focusables.at(-1)!.focus();
    fireEvent.keyDown(overlay, { key: 'Tab' });
    expect(focusables[0]).toHaveFocus();
    fireEvent.keyDown(overlay, { key: 'Tab', shiftKey: true });
    expect(focusables.at(-1)).toHaveFocus();
    fireEvent.keyDown(overlay, { key: 'Escape' });
    expect(outside).toHaveFocus();
    outside.remove();
  });

  it('never shows again during the visit, even when marking it celebrated fails', async () => {
    vi.mocked(appFetch).mockRejectedValue(new Error('offline'));
    pending([settlement()]);
    render(<MilestoneCelebration />);
    await dialog();
    await userEvent.click(screen.getByRole('button', { name: '略過' }));
    act(() => requestMilestoneCheck());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // A new page load in the same visit remembers it too.
    cleanup();
    render(<MilestoneCelebration />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('checks again on every route change and on request after a settlement or archive', async () => {
    pending([]);
    const view = render(<MilestoneCelebration />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    pathname = '/app/tasks';
    view.rerender(<MilestoneCelebration />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    pending([archived()]);
    act(() => requestMilestoneCheck());
    expect(await dialog()).toHaveAccessibleName('基金寶箱封存了！');
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('舊基金 已經結清並封存。辛苦了，冒險者們！');
    // While it is open, nothing else is read or stacked.
    act(() => requestMilestoneCheck());
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });

  it('releases the body of a 404 or error answer so the request does not stay open', async () => {
    const cancel = vi.fn().mockResolvedValue(undefined);
    fetchMock.mockResolvedValue({ ok: false, status: 404, body: { cancel }, json: vi.fn() });
    render(<MilestoneCelebration />);
    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays silent for an older API (404), errors, malformed data and while offline', async () => {
    for (const setup of [() => respond({ error: { code: 'NOT_FOUND' } }, 404), () => respond({ error: {} }, 503),
      () => respond({ data: { items: [{ id: 'x' }], total: 1 } }), () => fetchMock.mockRejectedValue(new TypeError('network'))]) {
      setup();
      render(<MilestoneCelebration />);
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      await act(async () => { await Promise.resolve(); });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      cleanup();
      fetchMock.mockReset();
    }
    online(false);
    pending([settlement()]);
    render(<MilestoneCelebration />);
    act(() => requestMilestoneCheck());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('waits while another dialog is open (one screen at a time)', async () => {
    const other = document.createElement('dialog');
    other.setAttribute('open', '');
    document.body.append(other);
    pending([settlement()]);
    render(<MilestoneCelebration />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByRole('dialog', { name: '結算完成！' })).not.toBeInTheDocument();
    other.remove();
    act(() => requestMilestoneCheck());
    expect(await screen.findByRole('dialog', { name: '結算完成！' })).toBeInTheDocument();
  });

  it('plays the adventure-complete strip once and holds its last frame', async () => {
    media({ '(min-width: 48rem)': true });
    const frames: string[] = [];
    let now = 0;
    const callbacks: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => callbacks.push(callback));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    pending([settlement()]);
    render(<MilestoneCelebration />);
    const overlay = await dialog();
    const sheet = overlay.querySelector<HTMLElement>('[data-celebration-variant]')!;
    expect(sheet.dataset.celebrationVariant).toBe('desktop');
    expect(sheet.style.backgroundImage).toContain('/pixel-ui/v1/motion/mimiku-adventure-complete-desktop.png');
    expect([sheet.style.width, sheet.style.height]).toEqual(['120px', '126px']);
    await waitFor(() => expect(sheet).toHaveAttribute('data-loaded'));
    const durations = timing.variants.desktop.celebration.frame_ms;
    for (let step = 0; step <= durations.reduce((a, b) => a + b, 0) + 20; step += 10) {
      now = step;
      const pendingCallbacks = callbacks.splice(0);
      act(() => pendingCallbacks.forEach((callback) => callback(now)));
      frames.push(sheet.style.getPropertyValue('--frame'));
    }
    expect([...new Set(frames)]).toEqual(['0', '1', '2', '3', '4', '5']);
    expect(frames.at(-1)).toBe('5');
    expect(callbacks).toHaveLength(0);
  });

  it('shows the last frame at once with reduced motion, on the phone strip', async () => {
    media({ '(prefers-reduced-motion: reduce)': true });
    const raf = vi.fn();
    vi.stubGlobal('requestAnimationFrame', raf);
    pending([quest()]);
    render(<MilestoneCelebration />);
    const sheet = (await dialog()).querySelector<HTMLElement>('[data-celebration-variant]')!;
    expect(sheet.dataset.celebrationVariant).toBe('phone');
    expect([sheet.style.width, sheet.style.height]).toEqual(['98px', '103px']);
    await waitFor(() => expect(sheet.style.getPropertyValue('--frame')).toBe('5'));
    expect(raf).not.toHaveBeenCalled();
  });

  it('marks the primary celebration for Home while open and waits for a running ledger', async () => {
    const events: boolean[] = [];
    const listener = (event: Event) => events.push((event as CustomEvent<{ active: boolean }>).detail.active);
    window.addEventListener(celebrationEvent, listener);
    const scene = document.createElement('div');
    scene.setAttribute('data-home-scene', 'desktop');
    scene.setAttribute('data-ledger', '');
    document.body.append(scene);
    media({ '(prefers-reduced-motion: reduce)': true });
    pending([settlement()]);
    render(<MilestoneCelebration />);
    const sheet = (await dialog()).querySelector<HTMLElement>('[data-celebration-variant]')!;
    expect(document.documentElement).toHaveAttribute(celebrationAttribute);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(sheet).not.toHaveAttribute('data-loaded');
    scene.removeAttribute('data-ledger');
    act(() => { window.dispatchEvent(new Event(homePrimaryEndEvent)); });
    await waitFor(() => expect(sheet.style.getPropertyValue('--frame')).toBe('5'));
    await userEvent.click(screen.getByRole('button', { name: '繼續冒險' }));
    expect(document.documentElement).not.toHaveAttribute(celebrationAttribute);
    expect(events).toEqual([true, false]);
    window.removeEventListener(celebrationEvent, listener);
    scene.remove();
  });
});

describe('V7: the class picker goes first, the celebration waits for the next page change', () => {
  const home = { context: { kind: 'PERSONAL' as const }, generated_at: '2026-12-01T00:00:00.000Z', task_count: 0, cards: [] };
  const go = (path: string) => { pathname = path; window.history.pushState(null, '', path); };
  beforeEach(() => go('/app'));
  afterEach(() => { document.documentElement.removeAttribute(celebrationDeferredAttribute); window.history.pushState(null, '', '/'); });

  it('waits while the picker is open and after it closes on this page, then plays after a page change', async () => {
    const user = userEvent.setup();
    pending([settlement()]);
    vi.mocked(appFetch).mockResolvedValueOnce({ data: { avatar_class: null, avatar_prompt_dismissed: true } });
    // One profile object: the page change below keeps Home's local choice (the picker stays closed).
    const avatar = { avatarClass: null, prompt: true };
    const view = render(<><MilestoneCelebration /><HomePage avatar={avatar} data={home} groups={[]} openQuick={false} /></>);
    expect(screen.getByRole('dialog', { name: '選擇你的職業' })).toBeInTheDocument();
    expect(document.documentElement.getAttribute(celebrationDeferredAttribute)).toBe('/app');
    act(() => requestMilestoneCheck());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(screen.queryByRole('dialog', { name: '結算完成！' })).not.toBeInTheDocument();

    // Closing the picker does not release it on this page.
    await user.click(screen.getByRole('button', { name: '之後再說' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    act(() => requestMilestoneCheck());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    // The next page change plays it.
    go('/app/tasks');
    view.rerender(<><MilestoneCelebration /><HomePage avatar={avatar} data={home} groups={[]} openQuick={false} /></>);
    expect(await screen.findByRole('dialog', { name: '結算完成！' })).toBeInTheDocument();
    expect(document.documentElement.hasAttribute(celebrationDeferredAttribute)).toBe(false);
  });

  it('keeps the usual timing without the picker', async () => {
    pending([settlement()]);
    render(<><MilestoneCelebration /><HomePage avatar={{ avatarClass: 'bard', prompt: false }} data={home} groups={[]} openQuick={false} /></>);
    expect(await screen.findByRole('dialog', { name: '結算完成！' })).toBeInTheDocument();
    expect(document.documentElement.hasAttribute(celebrationDeferredAttribute)).toBe(false);
  });
});
