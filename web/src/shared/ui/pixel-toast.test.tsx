import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { useEffect } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from '@/test/render-with-intl';
import { TOAST_DURATION_MS, useToast } from './pixel-toast';

const handle: { show: (text: string) => void } = { show: () => {} };
function Harness() {
  const { toast, showToast } = useToast();
  useEffect(() => { handle.show = showToast; }, [showToast]);
  return <>{toast}</>;
}
const show = (text: string) => handle.show(text);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('announces politely and disappears after four seconds (U5)', () => {
  render(<Harness />);
  const status = screen.getByRole('status');
  expect(status).toHaveAttribute('aria-live', 'polite');
  expect(status).toBeEmptyDOMElement();
  act(() => show('已儲存「午餐」'));
  expect(status).toHaveTextContent('已儲存「午餐」');
  expect(screen.getByRole('button', { name: '關閉提示' })).toBeVisible();
  act(() => { vi.advanceTimersByTime(TOAST_DURATION_MS - 1); });
  expect(status).toHaveTextContent('已儲存「午餐」');
  act(() => { vi.advanceTimersByTime(1); });
  expect(status).toBeEmptyDOMElement();
  expect(screen.queryByRole('button', { name: '關閉提示' })).not.toBeInTheDocument();
});

it('replaces the current message instead of stacking, with a fresh four seconds', () => {
  render(<Harness />);
  act(() => show('第一則'));
  act(() => { vi.advanceTimersByTime(3000); });
  act(() => show('第二則'));
  expect(screen.getAllByRole('status')).toHaveLength(1);
  expect(screen.getByRole('status')).toHaveTextContent('第二則');
  act(() => { vi.advanceTimersByTime(3000); });
  expect(screen.getByRole('status')).toHaveTextContent('第二則');
  act(() => { vi.advanceTimersByTime(1000); });
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

it('pauses while hovered or focused and closes from its button', () => {
  render(<Harness />);
  act(() => show('已刪除'));
  const close = screen.getByRole('button', { name: '關閉提示' });
  const box = close.parentElement!;
  act(() => { vi.advanceTimersByTime(1000); });
  fireEvent.pointerEnter(box);
  act(() => { vi.advanceTimersByTime(10_000); });
  expect(screen.getByRole('status')).toHaveTextContent('已刪除');
  fireEvent.pointerLeave(box);
  act(() => { vi.advanceTimersByTime(2999); });
  expect(screen.getByRole('status')).toHaveTextContent('已刪除');
  act(() => { close.focus(); });
  act(() => { vi.advanceTimersByTime(10_000); });
  expect(screen.getByRole('status')).toHaveTextContent('已刪除');
  fireEvent.click(close);
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

it('sits above the floating record button and skips the slide-in for reduced motion', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/shared/ui/pixel-toast.module.css'), 'utf8');
  expect(css).toMatch(/bottom: max\(\s*var\(--mimic-quick-action-clearance/);
  expect(css).toMatch(/z-index: 41;/);
  expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.toast \{ animation: none; \}/);
});
