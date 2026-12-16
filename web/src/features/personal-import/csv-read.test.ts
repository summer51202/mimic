import { describe, expect, it } from 'vitest';
import { decodeCsv, detectDelimiter, detectHeaderRow, parseCsv, tableFrom } from './csv-read';

// Big5 bytes for "日期,金額\n115/11/28,89" (日期 = A4E9 B4C1, 金額 = AAF7 C342), made up for the test.
const big5 = new Uint8Array([0xa4, 0xe9, 0xb4, 0xc1, 0x2c, 0xaa, 0xf7, 0xc3, 0x42, 0x0a, ...new TextEncoder().encode('115/11/28,89')]);

describe('decodeCsv', () => {
  it('reads UTF-8 and drops the BOM', () => {
    const bytes = new TextEncoder().encode('﻿日期,金額\n2026/11/28,89');
    expect(decodeCsv(bytes)).toEqual({ ok: true, text: '日期,金額\n2026/11/28,89', encoding: 'UTF-8' });
  });
  it('falls back to Big5 when UTF-8 gives replacement characters', () => {
    expect(decodeCsv(big5)).toEqual({ ok: true, text: '日期,金額\n115/11/28,89', encoding: 'Big5' });
  });
  it('decodes with an encoding the reader picked', () => {
    const sjis = new Uint8Array([0x93, 0xfa, 0x95, 0x74]); // 日付
    expect(decodeCsv(sjis, 'Shift_JIS')).toEqual({ ok: true, text: '日付', encoding: 'Shift_JIS' });
  });
});

describe('parseCsv', () => {
  it('handles quotes, delimiters and line breaks inside quotes, and escaped quotes', () => {
    const text = 'date,title,amount\r\n2026/11/28,"Shop, ""Main"" street\nfloor 2","1,280"\r\n\r\n2026/11/29,Cafe,145\n';
    expect(parseCsv(text)).toEqual([
      ['date', 'title', 'amount'],
      ['2026/11/28', 'Shop, "Main" street\nfloor 2', '1,280'],
      ['2026/11/29', 'Cafe', '145'],
    ]);
  });
  it('detects semicolons and tabs', () => {
    expect(detectDelimiter('Datum;Text;Betrag\n2026-11-28;Cafe;4,50\n2026-11-29;Bus;2,00')).toBe(';');
    expect(detectDelimiter('date\ttitle\tamount\n2026-11-28\tCafe, bar\t145')).toBe('\t');
    expect(detectDelimiter('date,title,amount\n2026-11-28,"a;b",145')).toBe(',');
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('detectHeaderRow', () => {
  it('skips bank title and account lines above the table', () => {
    const rows = parseCsv([
      'Sample Bank statement', 'Account,****1234', '',
      'Date,Description,Withdrawal,Deposit,Balance',
      '2026/11/28,Cafe,145,,10000', '2026/11/29,Salary,,50000,60000', '2026/11/30,Bus,30,,59970',
    ].join('\n'));
    const index = detectHeaderRow(rows);
    expect(index).toBe(2);
    expect(tableFrom(rows, index)).toMatchObject({ header: ['Date', 'Description', 'Withdrawal', 'Deposit', 'Balance'], columns: 5 });
  });
  it('finds the header when most data rows leave the last cell empty', () => {
    const rows = parseCsv(['Sample Bank (fake),,,', 'Date,Description,Withdrawal,Deposit',
      '2026/11/03,Shop,1250,', '2026/11/05,Cafe,85,', '2026/11/08,Salary,,30000', '2026/11/09,Metro,500,'].join('\n'));
    expect(detectHeaderRow(rows)).toBe(1);
  });
  it('uses the first row for an ordinary file and pads short rows', () => {
    const rows = parseCsv('a,b,c\n1,2,3\n4,5');
    expect(detectHeaderRow(rows)).toBe(0);
    expect(tableFrom(rows, 0).rows).toEqual([['1', '2', '3'], ['4', '5', '']]);
  });
});
