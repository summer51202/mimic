import { analysisRange, periodStart, shiftPeriod } from './analysis-period';

describe('analysis periods', () => {
  it('starts weeks on Monday, also across months and years', () => {
    expect(periodStart('week', '2026-12-21')).toBe('2026-12-21');
    expect(periodStart('week', '2026-12-27')).toBe('2026-12-21');
    expect(periodStart('week', '2027-01-03')).toBe('2026-12-28');
    expect(periodStart('week', '2024-03-01')).toBe('2024-02-26');
  });
  it('starts months and years on their first day', () => {
    expect(periodStart('month', '2026-12-23')).toBe('2026-12-01');
    expect(periodStart('year', '2026-12-23')).toBe('2026-01-01');
  });
  it('shifts across months, years and a leap February', () => {
    expect(shiftPeriod('month', '2026-01-01', -1)).toBe('2025-12-01');
    expect(shiftPeriod('week', '2024-02-26', 1)).toBe('2024-03-04');
    expect(shiftPeriod('week', '2026-01-05', -1)).toBe('2025-12-29');
    expect(shiftPeriod('year', '2024-01-01', -1)).toBe('2023-01-01');
  });
  it('counts only the days so far in the current period', () => {
    expect(analysisRange('month', '2026-12-05', '2026-12-23')).toEqual({ start: '2026-12-01', endExclusive: '2027-01-01', end: '2026-12-31',
      current: true, daysElapsed: 23, previousStart: '2026-11-01', previousEnd: '2026-11-23',
      trend: ['2026-07-01', '2026-08-01', '2026-09-01', '2026-10-01', '2026-11-01', '2026-12-01'] });
    expect(analysisRange('year', '2026-12-23', '2026-12-23').daysElapsed).toBe(357);
    expect(analysisRange('week', '2026-12-23', '2026-12-21').daysElapsed).toBe(1);
  });
  it('counts the whole of a past period', () => {
    expect(analysisRange('month', '2024-02-10', '2026-12-23')).toMatchObject({ end: '2024-02-29', current: false, daysElapsed: 29 });
    expect(analysisRange('year', '2024-05-05', '2026-12-23').daysElapsed).toBe(366);
    expect(analysisRange('month', '2026-11-30', '2026-12-01')).toMatchObject({ current: false, daysElapsed: 30 });
  });
  it.each([
    ['month', '2026-12-24', '2026-11-01', '2026-11-24'],
    ['month', '2026-12-01', '2026-11-01', '2026-11-01'],
    ['month', '2026-01-15', '2025-12-01', '2025-12-15'],
    ['month', '2026-03-31', '2026-02-01', '2026-02-28'],
    ['month', '2024-03-31', '2024-02-01', '2024-02-29'],
    ['month', '2024-02-29', '2024-01-01', '2024-01-29'],
    ['week', '2026-12-21', '2026-12-14', '2026-12-14'],
    ['week', '2026-12-24', '2026-12-14', '2026-12-17'],
    ['week', '2026-12-27', '2026-12-14', '2026-12-20'],
    ['week', '2027-01-01', '2026-12-21', '2026-12-25'],
    ['year', '2026-01-01', '2025-01-01', '2025-01-01'],
    ['year', '2026-12-24', '2025-01-01', '2025-12-24'],
    ['year', '2024-02-29', '2023-01-01', '2023-02-28'],
    ['year', '2025-02-28', '2024-01-01', '2024-02-28'],
  ] as const)('compares a running %s on %s with the same days before', (period, today, previousStart, previousEnd) => {
    expect(analysisRange(period, today, today)).toMatchObject({ current: true, previousStart, previousEnd });
  });
  it('compares a past period with the whole one before', () => {
    expect(analysisRange('month', '2026-11-10', '2026-12-24')).toMatchObject({ previousStart: '2026-10-01', previousEnd: '2026-10-31' });
    expect(analysisRange('month', '2024-03-05', '2026-12-24')).toMatchObject({ previousStart: '2024-02-01', previousEnd: '2024-02-29' });
    expect(analysisRange('week', '2026-12-20', '2026-12-24')).toMatchObject({ previousStart: '2026-12-07', previousEnd: '2026-12-13' });
    expect(analysisRange('year', '2025-06-01', '2026-12-24')).toMatchObject({ previousStart: '2024-01-01', previousEnd: '2024-12-31' });
  });
  it('accepts a later day of the current period and refuses a future one', () => {
    expect(analysisRange('month', '2026-12-31', '2026-12-23').current).toBe(true);
    expect(() => analysisRange('month', '2027-01-01', '2026-12-23')).toThrow('ANALYSIS_ANCHOR_FUTURE');
    expect(() => analysisRange('week', '2026-12-28', '2026-12-23')).toThrow('ANALYSIS_ANCHOR_FUTURE');
  });
});
