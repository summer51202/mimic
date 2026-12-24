import { expect, it } from 'vitest';
import { analysisHref, honoursCurrency, nextDay, readAnalysisParams } from './analysis-params';
import { barShare, compare, comparedDays, dailyAverage, periodLabel, shortAmount, trendLabel } from './analysis-format';

const id = '30000000-0000-4000-8000-000000000001';

it('reads the address, and falls back to the default for anything malformed', () => {
  expect(readAnalysisParams({})).toMatchObject({ period: 'month', scope: 'all' });
  expect(readAnalysisParams({ period: 'week', anchor: '2026-12-01', scope: 'shared', currency: 'JPY', prefer: 'TWD', category: id }))
    .toEqual({ period: 'week', anchor: '2026-12-01', scope: 'shared', currency: 'JPY', prefer: 'TWD', category: id });
  expect(readAnalysisParams({ period: 'day', anchor: '1 Dec', scope: ['all', 'shared'], currency: 'twd', prefer: 'x', category: 'x&scope=all' }))
    .toEqual({ period: 'month', anchor: undefined, scope: 'all', currency: undefined, prefer: undefined, category: undefined });
  expect(analysisHref({ period: 'week', scope: 'all', prefer: 'JPY' })).toBe('/app/analysis?period=week&scope=all&prefer=JPY');
  expect(analysisHref({ period: 'week', scope: 'all', currency: 'TWD', prefer: 'JPY' })).toBe('/app/analysis?period=week&scope=all&currency=TWD');
  expect(analysisHref({ period: 'month', anchor: '2026-12-01', scope: 'all' })).toBe('/app/analysis?period=month&anchor=2026-12-01&scope=all');
  expect(analysisHref({ period: 'year', scope: 'personal', currency: 'JPY', category: id })).toBe(`/app/analysis?period=year&scope=personal&currency=JPY&category=${id}`);
  expect(nextDay('2024-02-28')).toBe('2024-02-29');
  expect(nextDay('2026-12-31')).toBe('2027-01-01');
});

it('gives a percentage only when there is something to compare with', () => {
  expect(compare('15000', '10000', 'TWD', 'zh-TW')).toEqual({ direction: 'more', difference: '5000', rate: '50%' });
  expect(compare('876600', '1000000', 'TWD', 'en')).toEqual({ direction: 'less', difference: '123400', rate: '12.3%' });
  expect(compare('10000', '10000', 'TWD', 'ja')).toEqual({ direction: 'same', difference: '0', rate: null });
  expect(compare('10000', '0', 'TWD', 'zh-TW')).toEqual({ direction: 'more', difference: '10000', rate: null });
  expect(compare('100', '-100', 'TWD', 'zh-TW').rate).toBeNull();
  expect(compare('1000001', '1000000', 'JPY', 'zh-TW')).toEqual({ direction: 'more', difference: '1', rate: null });
});

it('shows differences in whole units, and less than half a unit as the same', () => {
  expect(compare('78065', '10', 'TWD', 'zh-TW').difference).toBe('78100');
  expect(compare('10', '78060', 'TWD', 'zh-TW').difference).toBe('78100');
  expect(compare('10049', '10000', 'TWD', 'zh-TW')).toEqual({ direction: 'same', difference: '0', rate: null });
  expect(compare('10050', '10000', 'TWD', 'zh-TW')).toMatchObject({ direction: 'more', difference: '100' });
});

it('keeps the preferred currency in a period without any records', () => {
  const counts = (yen: number, dollars: number) => [{ currency: 'JPY', count: yen }, { currency: 'TWD', count: dollars }];
  expect(honoursCurrency(counts(1, 5), 'JPY')).toBe(true);
  expect(honoursCurrency(counts(0, 5), 'JPY')).toBe(false);
  expect(honoursCurrency(counts(0, 0), 'TWD')).toBe(true);
  expect(honoursCurrency(counts(0, 0), 'USD')).toBe(false);
});

it('names the compared days', () => {
  const month = { start: '2026-11-01', end: '2026-11-24' }; const year = { start: '2025-01-01', end: '2025-12-24' };
  expect(comparedDays('month', month, 'zh-TW')).toBe('1–24');
  expect(comparedDays('month', { start: '2026-11-01', end: '2026-11-01' }, 'en')).toBe('1');
  expect(comparedDays('year', year, 'zh-TW')).toBe('1/1–12/24');
  expect(comparedDays('year', year, 'en')).toBe('Jan 1–Dec 24');
  expect(comparedDays('year', year, 'ja')).toBe('1/1–12/24');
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
