import { describe, expect, it } from 'vitest';
import { minorToMajorText, parseImportAmount, parseImportDate, readCurrency } from './csv-values';

const today = '2026-12-16';

describe('parseImportDate', () => {
  it.each([
    ['2026/11/28', '2026-11-28', false], ['2026-1-5', '2026-01-05', false], ['2026.11.28', '2026-11-28', false],
    ['20261128', '2026-11-28', false], ['2026/11/28 13:45', '2026-11-28', false], ['2026年11月28日', '2026-11-28', false],
    ['115/11/28', '2026-11-28', true], ['99/01/02', '2010-01-02', true], ['１１５／１１／２８', '2026-11-28', true],
  ])('reads %s', (raw, iso, roc) => {
    expect(parseImportDate(raw, today)).toEqual({ iso, roc, yearGuessed: false });
  });
  it('gives MM/DD the closest year that is not after today', () => {
    expect(parseImportDate('12/16', today)).toEqual({ iso: '2026-12-16', roc: false, yearGuessed: true });
    expect(parseImportDate('12/17', today)).toEqual({ iso: '2025-12-17', roc: false, yearGuessed: true });
    expect(parseImportDate('01/03', '2027-01-05')).toMatchObject({ iso: '2027-01-03' });
    expect(parseImportDate('12/30', '2027-01-05')).toMatchObject({ iso: '2026-12-30' });
    expect(parseImportDate('02/29', '2026-03-01')).toBeNull();
  });
  it.each(['', 'yesterday', '2026/13/01', '2026/02/30', '115/02/30', '1/2/3/4'])('rejects %j', raw => {
    expect(parseImportDate(raw, today)).toBeNull();
  });
});

describe('parseImportAmount', () => {
  it.each([
    ['89', 'TWD', '8900', false], ['1,280', 'TWD', '128000', false], ['NT$ 1,832', 'TWD', '183200', false],
    ['$145.5', 'TWD', '14550', false], ['１，２８０', 'TWD', '128000', false], ['(123)', 'TWD', '12300', true],
    ['-320', 'TWD', '32000', true], ['1280', 'JPY', '1280', false], ['¥1,280', 'JPY', '1280', false], ['1280円', 'JPY', '1280', false],
    ['1280.00', 'JPY', '1280', false], ['12.34', 'USD', '1234', false],
  ])('reads %s %s', (raw, currency, minor, negative) => {
    expect(parseImportAmount(raw, currency)).toEqual({ kind: 'amount', minor, negative });
  });
  it('marks decimals the currency does not have', () => {
    expect(parseImportAmount('12.5', 'JPY')).toEqual({ kind: 'precision' });
    expect(parseImportAmount('1.234', 'TWD')).toEqual({ kind: 'precision' });
  });
  it('tells empty from unreadable', () => {
    expect(parseImportAmount('  ', 'TWD')).toEqual({ kind: 'empty' });
    expect(parseImportAmount('abc', 'TWD')).toEqual({ kind: 'invalid' });
    expect(parseImportAmount('1,28', 'TWD')).toEqual({ kind: 'invalid' });
    expect(parseImportAmount('99999999999999999999', 'TWD')).toEqual({ kind: 'invalid' });
  });
  it('writes minor units back as typed text', () => {
    expect(minorToMajorText('12345', 'TWD')).toBe('123.45');
    expect(minorToMajorText('8900', 'TWD')).toBe('89');
    expect(minorToMajorText('5', 'TWD')).toBe('0.05');
    expect(minorToMajorText('1280', 'JPY')).toBe('1280');
  });
});

describe('readCurrency', () => {
  it.each([['TWD', 'TWD'], ['twd', 'TWD'], ['NT$', 'TWD'], ['新台幣', 'TWD'], ['円', 'JPY'], ['', null], ['??', null]])('reads %j', (raw, code) => {
    expect(readCurrency(raw)).toBe(code);
  });
});
