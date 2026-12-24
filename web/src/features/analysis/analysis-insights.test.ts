import { expect, it } from 'vitest';
import { dayLevels, entranceDelay, leadingBlanks, summarizePeriod } from './analysis-insights';
import { categoryColor, hasOwnColor, OTHER_COLOR, stackParts } from './category-colors';

const line = (name: string, amount: number, previous: number) => ({ category_id: name, name, system_key: null, personal_minor: String(amount), shared_minor: '0', previous_minor: String(previous) });
const summary = (total: number, previous = 1000) => ({ total: String(total), personal: String(total), shared: '0', previous_total: String(previous), count: 1 });

it('names the largest rise and fall in money, from 3% of the total up', () => {
  const categories = [line('A', 500, 490), line('B', 300, 200), line('C', 170, 250), line('D', 30, 60)];
  expect(summarizePeriod({ summary: summary(1000), categories })).toEqual({ top: 'A', up: { name: 'B', amount: '100' }, down: { name: 'C', amount: '80' } });
  expect(summarizePeriod({ summary: summary(1000), categories: [line('A', 970, 941), line('B', 30, 60)] })).toEqual({ top: 'A', up: null, down: { name: 'B', amount: '30' } });
  expect(summarizePeriod({ summary: summary(1000, 0), categories: [line('A', 1000, 0)] })).toEqual({ top: 'A', up: null, down: null });
  expect(summarizePeriod({ summary: { ...summary(0), count: 0 }, categories: [] })).toBeNull();
});

it('shades days by quarter of the days with spending', () => {
  expect(dayLevels(['0', '10', '20', '30', '40', '-5'])).toEqual([0, 1, 2, 3, 4, 0]);
  expect(dayLevels(['0', '7'])).toEqual([0, 1]);
  expect(dayLevels(['0', '0'])).toEqual([0, 0]);
});

it('starts the month under its weekday', () => {
  expect(['zh-TW', 'ja', 'en'].map(locale => leadingBlanks('2026-12-01', locale))).toEqual([1, 1, 2]);
  expect(['zh-TW', 'en'].map(locale => leadingBlanks('2026-11-01', locale))).toEqual([6, 0]);
});

it('ends every entrance within 0.8 s', () => {
  for (const count of [1, 2, 6, 16]) {
    const delays = Array.from({ length: count }, (_, index) => entranceDelay(index, count));
    expect(Math.max(...delays)).toBeLessThanOrEqual(400);
    expect(Math.max(0, ...delays.slice(1).map((delay, index) => delay - delays[index]))).toBeLessThanOrEqual(60);
  }
});

it('gives eight categories their own colour and joins the rest as Other, last', () => {
  expect(hasOwnColor('category.food')).toBe(true);
  expect([null, 'category.uncategorized', 'category.travel', 'toString'].map(categoryColor)).toEqual(Array(4).fill(OTHER_COLOR));
  const part = (id: string, key: string | null, amount: number) => ({ category_id: id, system_key: key, amount: BigInt(amount) });
  expect(stackParts([part('own', null, 90), part('food', 'category.food', 10), part('home', 'category.housing', 40), part('none', 'category.uncategorized', 5), part('back', 'category.shopping', -3)])
    .map(item => [item.id, Number(item.amount)])).toEqual([['home', 40], ['food', 10], [null, 95]]);
});
