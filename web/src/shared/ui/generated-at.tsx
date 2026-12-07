"use client";

import { useLocale } from 'next-intl';

import { intlLocale, resolveLocale } from '@/i18n/config';
import { dayIn, formatInstant } from '@/shared/i18n/format-date';
import { useFormatInstant } from '@/shared/i18n/use-browser-clock';

/**
 * V8: the "as of" instant in the reader's browser timezone. Before the browser clock is known (server
 * render and hydration) the same shape is laid out invisibly, so nothing shifts and no wrong time shows.
 */
export function GeneratedAt({ value }: { value: string }) {
  const locale = intlLocale(resolveLocale(useLocale()));
  const local = useFormatInstant()(value);
  if (local !== null) return <time dateTime={value}>{local}</time>;
  return <time dateTime={value} style={{ visibility: 'hidden' }}>{formatInstant(value, locale, 'UTC', dayIn(value, 'UTC'))}</time>;
}
