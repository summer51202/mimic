import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { findTaskTarget, parseTaskId, taskHref, TASK_HIGHLIGHT_MS, useTaskLanding, withoutTask } from './task-target';

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const entity = '00000000-0000-4000-8000-00000000000a';

beforeEach(() => {
  router.replace.mockReset();
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as typeof window.scrollTo;
  window.history.replaceState(null, '', `/app/spaces/s1?quick=1&task=POOLED_CONTRIBUTION:${entity}`);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('builds and reads task links without touching other parameters (U3)', () => {
  expect(parseTaskId(`SHARED_TRANSFER_SEND:${entity}`)).toEqual({ kind: 'SHARED_TRANSFER_SEND', entityId: entity });
  expect(parseTaskId('nonsense')).toBeNull();
  expect(parseTaskId('A:<script>')).toBeNull();
  expect(taskHref({ id: `POOLED_SHORTFALL:${entity}`, href: '/app/spaces/s1' })).toBe(`/app/spaces/s1?task=POOLED_SHORTFALL:${entity}`);
  expect(taskHref({ id: 'bad id', href: '/app/spaces/s1' })).toBe('/app/spaces/s1');
  expect(withoutTask('/app/spaces/s1', `?quick=1&task=X:${entity}`)).toBe('/app/spaces/s1?quick=1');
  expect(withoutTask('/app/spaces/s1', `?task=X:${entity}`)).toBe('/app/spaces/s1');
});

it('finds only an enabled control for the task kind on the matching row', () => {
  document.body.innerHTML = `<ul>
    <li data-task-entity="${entity}"><button data-task-action="POOLED_REIMBURSEMENT_SEND">send</button></li>
    <li data-task-entity="other"><button data-task-action="POOLED_CONTRIBUTION">confirm</button></li>
    <li data-task-entity="disabled"><button data-task-action="POOLED_CONTRIBUTION" disabled>confirm</button></li>
    <div data-task-entity="space" data-task-action="POOLED_SHORTFALL" tabindex="-1">shortfall</div></ul>`;
  expect(findTaskTarget(document, `POOLED_REIMBURSEMENT_SEND:${entity}`)?.textContent).toBe('send');
  expect(findTaskTarget(document, `POOLED_REIMBURSEMENT_RECEIVE:${entity}`)).toBeNull();
  expect(findTaskTarget(document, 'POOLED_CONTRIBUTION:disabled')).toBeNull();
  expect(findTaskTarget(document, 'POOLED_SHORTFALL:space')?.textContent).toBe('shortfall');
  document.body.innerHTML = '';
});

function Landing({ task, onMissing }: { task?: string; onMissing: () => void }) {
  useTaskLanding(task, onMissing);
  return <ul><li data-task-entity={entity}><span>row</span><button data-task-action="POOLED_CONTRIBUTION">確認投入</button></li></ul>;
}

it('scrolls to the row, marks it, focuses its control and drops `task` from the URL', async () => {
  vi.useFakeTimers();
  const missing = vi.fn();
  render(<Landing task={`POOLED_CONTRIBUTION:${entity}`} onMissing={missing} />);
  await act(async () => { vi.advanceTimersByTime(20); });
  const button = screen.getByRole('button', { name: '確認投入' });
  const row = button.closest('li')!;
  expect(row.scrollIntoView).toHaveBeenCalled();
  expect(button).toHaveFocus();
  expect(row).toHaveAttribute('data-task-highlight');
  expect(missing).not.toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/app/spaces/s1?quick=1', { scroll: false });
  act(() => { vi.advanceTimersByTime(TASK_HIGHLIGHT_MS); });
  expect(row).not.toHaveAttribute('data-task-highlight');
});

it('stays at the top and reports a task that is no longer on the page', async () => {
  vi.useFakeTimers();
  const missing = vi.fn();
  render(<Landing task={`SHARED_TRANSFER_RECEIVE:${entity}`} onMissing={missing} />);
  await act(async () => { vi.advanceTimersByTime(20); });
  expect(missing).toHaveBeenCalledTimes(1);
  expect(window.scrollTo).toHaveBeenCalledWith({ top: 0 });
  expect(screen.getByRole('button', { name: '確認投入' })).not.toHaveFocus();
  expect(router.replace).toHaveBeenCalledWith('/app/spaces/s1?quick=1', { scroll: false });
});

it('does nothing without a task', async () => {
  vi.useFakeTimers();
  render(<Landing onMissing={vi.fn()} />);
  await act(async () => { vi.advanceTimersByTime(20); });
  expect(router.replace).not.toHaveBeenCalled();
});
