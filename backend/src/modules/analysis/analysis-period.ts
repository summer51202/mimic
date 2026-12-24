export const ANALYSIS_PERIODS = ['week', 'month', 'year'] as const;
export type AnalysisPeriod = (typeof ANALYSIS_PERIODS)[number];
export const ANALYSIS_SCOPES = ['all', 'personal', 'shared'] as const;
export type AnalysisScope = (typeof ANALYSIS_SCOPES)[number];
export const TREND_PERIODS = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Calendar days as `YYYY-MM-DD`; all arithmetic is in UTC, so no time zone ever moves a day. */
const toDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

/** The first day of the period `day` is in. Weeks start on Monday. */
export function periodStart(period: AnalysisPeriod, day: string): string {
  if (period === 'year') return `${day.slice(0, 4)}-01-01`;
  if (period === 'month') return `${day.slice(0, 7)}-01`;
  const date = toDate(day);
  return toDay(new Date(date.getTime() - ((date.getUTCDay() + 6) % 7) * DAY_MS));
}

/** `start` must be the first day of a period. */
export function shiftPeriod(period: AnalysisPeriod, start: string, count: number): string {
  const date = toDate(start);
  if (period === 'week') date.setUTCDate(date.getUTCDate() + count * 7);
  else if (period === 'month') date.setUTCMonth(date.getUTCMonth() + count);
  else date.setUTCFullYear(date.getUTCFullYear() + count);
  return toDay(date);
}

export interface AnalysisRange {
  start: string; endExclusive: string; end: string; current: boolean; daysElapsed: number; previousStart: string;
  /** Last day of the comparison: the same days of the previous period while this one is running, otherwise all of it. */
  previousEnd: string;
  /** First days of the last six periods, this one last. */
  trend: string[];
}

/** The day of the period before that `today` is compared with; a shorter month ends on its own last day. */
function samePoint(period: AnalysisPeriod, previousStart: string, today: string): string {
  if (period === 'week') return toDay(new Date(toDate(today).getTime() - 7 * DAY_MS));
  const month = period === 'month' ? previousStart.slice(0, 7) : `${previousStart.slice(0, 4)}${today.slice(4, 7)}`;
  const last = new Date(toDate(shiftPeriod('month', `${month}-01`, 1)).getTime() - DAY_MS).getUTCDate();
  return `${month}-${String(Math.min(Number(today.slice(8)), last)).padStart(2, '0')}`;
}

export function analysisRange(period: AnalysisPeriod, anchor: string, today: string): AnalysisRange {
  const start = periodStart(period, anchor);
  if (start > today) throw new Error('ANALYSIS_ANCHOR_FUTURE');
  const endExclusive = shiftPeriod(period, start, 1);
  const current = today < endExclusive;
  const previousStart = shiftPeriod(period, start, -1);
  const until = current ? toDate(today).getTime() + DAY_MS : toDate(endExclusive).getTime();
  return {
    start, endExclusive, end: toDay(new Date(toDate(endExclusive).getTime() - DAY_MS)), current,
    daysElapsed: Math.round((until - toDate(start).getTime()) / DAY_MS),
    previousStart, previousEnd: current ? samePoint(period, previousStart, today) : toDay(new Date(toDate(start).getTime() - DAY_MS)),
    trend: Array.from({ length: TREND_PERIODS }, (_, index) => shiftPeriod(period, start, index - TREND_PERIODS + 1)),
  };
}
