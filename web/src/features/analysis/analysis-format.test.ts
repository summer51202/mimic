import { expect, it } from 'vitest';
import { analysisHref, nextDay, readAnalysisParams } from './analysis-params';
import { barShare, compare, dailyAverage, periodLabel, shortAmount, trendLabel } from './analysis-format';

const id = '30000000-0000-4000-8000-000000000001';

it('reads the address, and falls back to the default for anything malformed', () => {
  expect(readAnalysisParams({})).toMatchObject({ period: 'month', scope: 'all' });
  expect(readAnalysisParams({ period: 'week', anchor: '2026-12-01', scope: 'shared', currency: 'JPY', category: id }))
    .toEqual({ period: 'week', anchor: '2026-12-01', scope: 'shared', currency: 'JPY', category: id });
  expect(readAnalysisParams({ period: 'day', anchor: '1 Dec', scope: ['all', 'shared'], currency: 'twd', category: 'x&scope=all' }))
    .toEqual({ period: 'month', anchor: undefined, scope: 'all', currency: undefined, category: undefined });
  expect(analysisHref({ period: 'month', anchor: '2026-12-01', scope: 'all' })).toBe('/app/analysis?period=month&anchor=2026-12-01&scope=all');
  expect(analysisHref({ period: 'year', scope: 'personal', currency: 'JPY', category: id })).toBe(`/app/analysis?period=year&scope=personal&currency=JPY&category=${id}`);
  expect(nextDay('2024-02-28')).toBe('2024-02-29');
  expect(nextDay('2026-12-31')).toBe('2027-01-01');
});

it('gives a percentage only when there is something to compare with', () => {
  expect(compare('15000', '10000', 'zh-TW')).toEqual({ direction: 'more', difference: '5000', rate: '50%' });
  expect(compare('8766', '10000', 'en')).toEqual({ direction: 'less', difference: '1234', rate: '12.3%' });
  expect(compare('10000', '10000', 'ja')).toEqual({ direction: 'same', difference: '0', rate: null });
  expect(compare('10000', '0', 'zh-TW')).toEqual({ direction: 'more', difference: '10000', rate: null });
  expect(compare('100', '-100', 'zh-TW').rate).toBeNull();
  expect(compare('1000001', '1000000', 'zh-TW')).toEqual({ direction: 'more', difference: '1', rate: null });
});

it('writes short amounts the way each language does', () => {
  const short = (whole: number, locale: 'zh-TW' | 'en' | 'ja') => shortAmount(String(whole * 100), 'TWD', locale);
  expect([0, 999, 21_300, 213_400, 1_250_000].map(value => short(value, 'zh-TW'))).toEqual(['0', '999', '21.3k', '213k', '1.3M']);
  expect([999, 21_300, 213_400].map(value => short(value, 'en'))).toEqual(['999', '21.3K', '213K']);
  expect(short(21_300, 'ja')).toBe('2.1万');
  expect(shortAmount('21300', 'JPY', 'en')).toBe('21.3K');
  expect(shortAmount('-21300', 'JPY', 'zh-TW')).toBe('-21.3k');
});

it('averages over the days so far, whole from 100 units up', () => {
  expect(dailyAverage('100000', 3, 'TWD')).toBe('33300');
  expect(dailyAverage('10000', 3, 'TWD')).toBe('3333');
  expect(dailyAverage('-100000', 3, 'TWD')).toBe('-33300');
  expect(dailyAverage('1000', 3, 'JPY')).toBe('333');
  expect(dailyAverage('0', 23, 'TWD')).toBe('0');
});

it('draws no bar for a negative amount', () => {
  expect(barShare('50', BigInt(200))).toBe('25.0%');
  expect(barShare('-50', BigInt(200))).toBe('0%');
  expect(barShare('0', BigInt(0))).toBe('0%');
});

it('names periods, with the year for a week outside this year', () => {
  const label = (key: string, values: { year: string; month: string }) => `${key} ${values.year} ${values.month}`;
  const month = { start: '2026-12-01', end: '2026-12-31', today: '2026-12-23' };
  expect(periodLabel('month', month, 'zh-TW', label)).toBe('monthLabel 2026 12');
  expect(periodLabel('month', month, 'en', label)).toBe('monthLabel 2026 December');
  expect(periodLabel('year', { ...month, start: '2026-01-01' }, 'ja', label)).toContain('yearLabel 2026');
  const week = periodLabel('week', { start: '2026-12-20', end: '2026-12-26', today: '2026-12-23' }, 'zh-TW', label);
  expect(week).toMatch(/12\/20.* – .*12\/26/);
  expect(week).not.toContain('2026');
  expect(periodLabel('week', { start: '2026-12-27', end: '2027-01-02', today: '2027-01-01' }, 'en', label)).toMatch(/2026.*2027/);
  expect(trendLabel('week', '2026-12-20', 'zh-TW')).toBe('12/20');
  expect(trendLabel('month', '2026-12-01', 'zh-TW')).toBe('12月');
  expect(trendLabel('month', '2026-12-01', 'en')).toBe('Dec');
  expect(trendLabel('year', '2026-01-01', 'ja')).toBe('2026');
});
