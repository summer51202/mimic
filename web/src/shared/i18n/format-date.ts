/**
 * U13 / V8: locale-aware dates for Home, tasks and the adventure log.
 * Pure functions; the browser's timezone and "today" come from `useBrowserClock`.
 */

const isoDay = /^(\d{4})-(\d{2})-(\d{2})$/;

/** YYYY-MM-DD of `instant` in `timeZone` (UTC when the zone is unknown). */
export function dayIn(instant: Date | string, timeZone: string): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function dayNumber(value: string): number | null {
  const match = isoDay.exec(value);
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000 : null;
}

/**
 * A calendar day (YYYY-MM-DD) in the reader's language: "today" / "yesterday" / "tomorrow" next to
 * `today`, otherwise month and day ("Dec 3" in English), with the year when it is not `today`'s year.
 * Without `today` (before the browser clock is known) the absolute form always carries the year.
 */
export function formatDay(value: string, locale: string, today?: string | null): string {
  const diff = today ? daysFrom(today, value) : null;
  if (diff !== null && diff >= -1 && diff <= 1) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(diff, 'day');
  return formatDate(value, locale, today);
}

/** Days from `today` to `value`, both YYYY-MM-DD: 0 today, -1 yesterday. */
export function daysFrom(today: string, value: string): number | null {
  const [from, to] = [dayNumber(today), dayNumber(value)];
  return from === null || to === null ? null : to - from;
}

/** `formatDay` without the relative words. */
export function formatDate(value: string, locale: string, today?: string | null): string {
  const day = dayNumber(value);
  if (day === null) return value;
  const sameYear = !!today && dayNumber(today) !== null && today.slice(0, 4) === value.slice(0, 4);
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }),
  }).format(new Date(day * 86_400_000));
}

/** An API instant as day (see `formatDay`) and 24-hour time, both in `timeZone`. */
export function formatInstant(value: string, locale: string, timeZone: string, today: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  let time: string;
  try {
    time = new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  } catch {
    time = value.slice(11, 16);
  }
  return `${formatDay(dayIn(date, timeZone), locale, today)} ${time}`;
}
