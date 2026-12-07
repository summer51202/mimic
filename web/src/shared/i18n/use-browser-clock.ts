"use client";

import { useLocale } from 'next-intl';
import { useSyncExternalStore } from 'react';

import { intlLocale, resolveLocale } from '@/i18n/config';
import { dayIn, formatDay, formatInstant } from './format-date';

export type BrowserClock = { timeZone: string; today: string };

let cached: BrowserClock | null = null;

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function snapshot(): BrowserClock {
  const timeZone = browserTimeZone();
  const today = dayIn(new Date(), timeZone);
  if (!cached || cached.timeZone !== timeZone || cached.today !== today) cached = { timeZone, today };
  return cached;
}

function subscribe(onChange: () => void) {
  // A tab left open past midnight picks up the new "today" when it is shown again.
  document.addEventListener('visibilitychange', onChange);
  window.addEventListener('focus', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
    window.removeEventListener('focus', onChange);
  };
}

/**
 * V8: the reader's timezone and today's date. The server cannot know the browser's timezone, so the
 * server render and hydration see `null` and the browser value arrives right after mount (no mismatch).
 * Client-side navigations read the browser value directly.
 */
export function useBrowserClock(): BrowserClock | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** U13: formats a calendar day for the current language; relative words once the clock is known. */
export function useFormatDay() {
  const locale = intlLocale(resolveLocale(useLocale()));
  const clock = useBrowserClock();
  return (value: string) => formatDay(value, locale, clock?.today);
}

/** V8: an API instant in the browser's timezone, or `null` until the browser clock is known. */
export function useFormatInstant() {
  const locale = intlLocale(resolveLocale(useLocale()));
  const clock = useBrowserClock();
  return (value: string) => clock ? formatInstant(value, locale, clock.timeZone, clock.today) : null;
}
