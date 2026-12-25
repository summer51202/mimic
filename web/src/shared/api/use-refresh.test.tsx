import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useRefresh } from './use-refresh';

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('keeps waking React while a refresh is pending, and stops when it is done', async () => {
  vi.useFakeTimers();
  let renders = 0; let arrive!: () => void;
  // A transition that stays pending until the new page is there, as the router's does.
  router.refresh.mockImplementation(() => new Promise<void>(resolve => { arrive = resolve; }));
  function Page() { renders += 1; const refresh = useRefresh(); return <button onClick={refresh}>refresh</button>; }
  render(<Page />);
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  const idle = renders;
  await act(async () => { screen.getByRole('button').click(); });
  expect(router.refresh).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
  expect(renders).toBeGreaterThanOrEqual(idle + 4);
  await act(async () => { arrive(); await vi.advanceTimersByTimeAsync(0); });
  const done = renders;
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  expect(renders).toBe(done);
});
