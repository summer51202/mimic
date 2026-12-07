import { describe, expect, it } from 'vitest';
import { dayIn, formatDay, formatInstant } from './format-date';

const today = '2026-12-07';

describe('formatDay (U13)', () => {
  it.each([
    ['zh-TW', ['今天', '昨天', '明天']],
    ['en-US', ['today', 'yesterday', 'tomorrow']],
    ['ja-JP', ['今日', '昨日', '明日']],
  ] as const)('uses relative words next to today in %s', (locale, [now, before, after]) => {
    expect(formatDay('2026-12-07', locale, today)).toBe(now);
    expect(formatDay('2026-12-06', locale, today)).toBe(before);
    expect(formatDay('2026-12-08', locale, today)).toBe(after);
  });

  it('crosses month and year boundaries for relative days', () => {
    expect(formatDay('2026-12-31', 'en-US', '2027-01-01')).toBe('yesterday');
    expect(formatDay('2027-03-01', 'zh-TW', '2027-02-28')).toBe('明天');
  });

  it.each([
    ['zh-TW', '12月3日', '2025年12月3日'],
    ['en-US', 'Dec 3', 'Dec 3, 2025'],
    ['ja-JP', '12月3日', '2025年12月3日'],
  ] as const)('formats other days as month and day in %s, with the year outside this year', (locale, thisYear, otherYear) => {
    expect(formatDay('2026-12-03', locale, today)).toBe(thisYear);
    expect(formatDay('2025-12-03', locale, today)).toBe(otherYear);
    expect(formatDay('2027-01-09', locale, today)).toContain('2027');
  });

  it('keeps the year and never uses relative words before the browser clock is known', () => {
    expect(formatDay('2026-12-07', 'en-US')).toBe('Dec 7, 2026');
    expect(formatDay('2026-12-07', 'en-US', null)).toBe('Dec 7, 2026');
  });

  it('returns values that are not calendar days unchanged', () => {
    expect(formatDay('soon', 'en-US', today)).toBe('soon');
  });
});

describe('formatInstant (V8)', () => {
  it('shows the instant in the given timezone, without a UTC label', () => {
    expect(formatInstant('2026-12-06T16:30:00.000Z', 'zh-TW', 'Asia/Taipei', today)).toBe('今天 00:30');
    expect(formatInstant('2026-12-06T16:30:00.000Z', 'en-US', 'America/New_York', today)).toBe('yesterday 11:30');
    expect(formatInstant('2026-11-30T03:05:00.000Z', 'ja-JP', 'Asia/Tokyo', today)).toBe('11月30日 12:05');
    expect(formatInstant('2026-11-30T03:05:00.000Z', 'en-US', 'UTC', today)).not.toMatch(/UTC/);
  });

  it('falls back to UTC for an unknown timezone', () => {
    expect(dayIn('2026-11-30T16:30:00.000Z', 'Not/AZone')).toBe('2026-11-30');
    expect(formatInstant('2026-11-30T16:30:00.000Z', 'en-US', 'Not/AZone', today)).toBe('Nov 30 16:30');
  });
});
