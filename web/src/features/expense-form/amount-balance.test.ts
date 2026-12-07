import { describe, expect, it } from 'vitest';
import { amountBalance, minorToMajorString } from './amount-balance';

describe('amountBalance', () => {
  it('reports the amount still to assign and the empty rows', () => {
    expect(amountBalance('10.00', { a: '4', b: '' }, ['a', 'b'], 'USD')).toEqual({ state: 'SHORT', differenceMinor: '600', emptyIds: ['b'] });
  });
  it('reports an amount over the total', () => {
    expect(amountBalance('10', { a: '7', b: '5.5' }, ['a', 'b'], 'USD')).toEqual({ state: 'OVER', differenceMinor: '250', emptyIds: [] });
  });
  it('reports an exact match, counting a zero row', () => {
    expect(amountBalance('900', { a: '900', b: '0' }, ['a', 'b'], 'TWD')).toEqual({ state: 'EXACT', differenceMinor: '0', emptyIds: [] });
  });
  it('stays silent while the total or an entered amount cannot be read', () => {
    expect(amountBalance('', { a: '1' }, ['a'], 'TWD')).toBeNull();
    expect(amountBalance('10', { a: '1.234' }, ['a'], 'USD')).toBeNull();
    expect(amountBalance('10', { a: 'abc' }, ['a'], 'USD')).toBeNull();
  });
  it('only counts the selected rows', () => {
    expect(amountBalance('5', { a: '5', b: '9' }, ['a'], 'TWD')?.state).toBe('EXACT');
  });
  it('turns minor units back into an editable major amount', () => {
    expect(minorToMajorString('5', 'USD')).toBe('0.05');
    expect(minorToMajorString('1250', 'USD')).toBe('12.50');
    expect(minorToMajorString('900', 'TWD')).toBe('9.00');
    expect(minorToMajorString('900', 'JPY')).toBe('900');
  });
});
