/** U7: previous / next month for the personal chest's month field (YYYY-MM). */
export function shiftMonth(month: string, delta: number): string {
  const [year, value] = month.split('-').map(Number);
  const index = year * 12 + (value - 1) + delta;
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** The month (YYYY-MM) a day (YYYY-MM-DD) falls in. */
export function monthOf(day: string): string {
  return day.slice(0, 7);
}

/** The month in words (Intl, the reader's language) for a screen reader name. */
export function monthName(month: string, locale: string): string {
  const [year, value] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', year: 'numeric', month: 'long' }).format(new Date(Date.UTC(year, value - 1, 1)));
}
