import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearQuickExpense } from './clear-quick-expense';
import { useHideOnScroll } from './use-hide-on-scroll';
import { useQuickRequest } from './use-quick-request';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));
beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); window.history.replaceState(null, '', '/'); });

it('takes the request out of the address without a new page, and sees the next one', () => {
  window.history.replaceState(null, '', '/app/personal?space=a&quick=1&entry=text#row');
  const fetched = vi.spyOn(globalThis, 'fetch');
  const { result, rerender } = renderHook(() => useQuickRequest(true));
  expect(result.current).toBe(true);
  const length = window.history.length;
  clearQuickExpense();
  expect(window.location.pathname + window.location.search + window.location.hash).toBe('/app/personal?space=a#row');
  expect(window.history.length).toBe(length);
  expect(fetched).not.toHaveBeenCalled();
  rerender();
  expect(result.current).toBe(false);
  window.history.replaceState(null, '', '/app/personal?space=a&quick=1');
  rerender();
  expect(result.current).toBe(true);
});

function scroller() {
  const button = document.createElement('button');
  document.body.append(button);
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(3000);
  const control = { current: button };
  const { result } = renderHook(() => useHideOnScroll(true, control));
  const to = (y: number) => act(() => { Object.defineProperty(window, 'scrollY', { value: y, configurable: true }); window.dispatchEvent(new Event('scroll')); });
  return { button, result, to };
}
afterEach(() => { Object.defineProperty(window, 'scrollY', { value: 0, configurable: true }); document.body.replaceChildren(); });

it('leaves on the way down and comes back on the way up, at rest and at the end', () => {
  const { result, to } = scroller();
  to(2); expect(result.current).toBe(false);
  to(100); expect(result.current).toBe(true);
  to(80); expect(result.current).toBe(false);
  to(200); expect(result.current).toBe(true);
  act(() => { vi.advanceTimersByTime(599); }); expect(result.current).toBe(true);
  act(() => { vi.advanceTimersByTime(1); }); expect(result.current).toBe(false);
  to(400); expect(result.current).toBe(true);
  to(3000 - window.innerHeight); expect(result.current).toBe(false);
});

it('stays while the keyboard is on it, and returns when Tab reaches it', () => {
  const { button, result, to } = scroller();
  const matches = vi.spyOn(button, 'matches').mockReturnValue(true);
  to(100); expect(result.current).toBe(false);
  matches.mockReturnValue(false);
  to(200); expect(result.current).toBe(true);
  act(() => button.focus()); expect(result.current).toBe(false);
});
