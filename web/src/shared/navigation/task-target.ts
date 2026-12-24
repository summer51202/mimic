"use client";

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * U3: a task card opens the chest at the row it is about.
 *
 * Task ids are `KIND:<entityId>` (API home tasks). The chest pages mark each row a task can point at
 * with `data-task-entity="<entityId>"` and the control that completes it with
 * `data-task-action="<KIND>"`:
 * - POOLED_CONTRIBUTION: contribution occurrence row → its "confirm" button
 * - POOLED_REIMBURSEMENT_SEND / _RECEIVE: reimbursement (on the advance row) → its "sent" / "received" button
 * - SHARED_TRANSFER_SEND / _RECEIVE: settlement transfer row → its "paid" / "received" button
 * - SHARED_EXPENSE: an expense row of a shared chest (from the analysis page, not a task) → the button that opens it, or the row
 * - POOLED_SHORTFALL: the chest (entity = space id) → the shortfall notice itself
 * A row without that control (already done, or no longer yours) counts as not found.
 */
const taskId = /^([A-Z_]+):([0-9A-Za-z-]+)$/;
export const TASK_HIGHLIGHT_MS = 3000;

export function parseTaskId(value: string | null | undefined): { kind: string; entityId: string } | null {
  const match = value ? taskId.exec(value) : null;
  return match ? { kind: match[1], entityId: match[2] } : null;
}

/** The chest link of a task card, pointing at the task (`?task=KIND:<entityId>`). */
export function taskHref(task: { id: string; href: string }): string {
  if (!parseTaskId(task.id)) return task.href;
  return `${task.href}${task.href.includes('?') ? '&' : '?'}task=${task.id}`;
}

/** The control a task asks for, when it is still on the page. */
export function findTaskTarget(root: ParentNode, value: string): HTMLElement | null {
  const parsed = parseTaskId(value);
  if (!parsed) return null;
  const rows = root.querySelectorAll<HTMLElement>('[data-task-entity]');
  for (const row of rows) {
    if (row.dataset.taskEntity !== parsed.entityId) continue;
    if (row.dataset.taskAction?.split(' ').includes(parsed.kind)) return row;
    const action = [...row.querySelectorAll<HTMLElement>('[data-task-action]')]
      .find((element) => element.dataset.taskAction?.split(' ').includes(parsed.kind) && !(element as HTMLButtonElement).disabled);
    if (action) return action;
  }
  return null;
}

/** URL without the `task` parameter (other parameters kept). */
export function withoutTask(pathname: string, search: string, hash = ''): string {
  const params = new URLSearchParams(search);
  params.delete('task');
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ''}${hash}`;
}

function reducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Reads `?task=` once after the chest renders: scrolls to the row, marks it briefly (an outline, not
 * only colour), moves focus to the control the task asks for, and removes `task` from the URL so a
 * reload does not jump again. When the row is gone it stays at the top and calls `onMissing`.
 */
export function useTaskLanding(task: string | undefined, onMissing: () => void) {
  const router = useRouter();
  const handled = useRef(false);
  const missing = useRef(onMissing);
  useEffect(() => { missing.current = onMissing; }, [onMissing]);
  useEffect(() => {
    if (!task || handled.current) return;
    const frame = window.requestAnimationFrame(() => {
      handled.current = true;
      const target = findTaskTarget(document, task);
      if (target) {
        const row = target.closest<HTMLElement>('[data-task-entity]') ?? target;
        row.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
        target.focus({ preventScroll: true });
        row.setAttribute('data-task-highlight', '');
        window.setTimeout(() => row.removeAttribute('data-task-highlight'), TASK_HIGHLIGHT_MS);
      } else {
        window.scrollTo({ top: 0 });
        missing.current();
      }
      router.replace(withoutTask(window.location.pathname, window.location.search, window.location.hash), { scroll: false });
    });
    // The highlight timer keeps running: the mark ends on its own after the URL changes.
    return () => { window.cancelAnimationFrame(frame); };
  }, [router, task]);
}
