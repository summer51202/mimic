import { expect, it } from 'vitest';
import { monthName, monthOf, shiftMonth } from './month-nav';

it('moves across year boundaries (U7)', () => {
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2026-06', 1)).toBe('2026-07');
  expect(monthOf('2026-12-09')).toBe('2026-12');
});

it('names the target month in the reader language', () => {
  expect(monthName('2026-11', 'zh-TW')).toBe('2026年11月');
  expect(monthName('2026-11', 'en')).toBe('November 2026');
  expect(monthName('2026-11', 'ja')).toBe('2026年11月');
});
