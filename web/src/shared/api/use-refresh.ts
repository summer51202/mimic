"use client";

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useReducer, useTransition } from 'react';

const WAKE_MS = 250;

/**
 * `router.refresh()` that is sure to reach the screen. The React inside Next 16.2 (19.3 canary) can miss that the new data has arrived (`pingSuspendedRoot`
 * notes nothing when the data comes in while the waiting page is being rendered). The update then stays pending with nothing
 * scheduled, and the old page stays until something else on it changes. While a refresh is pending this makes that change.
 */
export function useRefresh(): () => void {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [, wake] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(wake, WAKE_MS);
    return () => clearInterval(timer);
  }, [pending]);
  return useCallback(() => startTransition(() => router.refresh()), [router]);
}
