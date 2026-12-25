import { describe, expect, it } from 'vitest';
import { parseCsv, tableFrom } from './csv-read';
import { guessMapping, templateKey } from './import-mapping';
import { applyPreview, buildCandidates, editCandidate, filterCandidates, hasError, markRejected, selectedTotal, sentCandidates, writeRows } from './import-candidates';

const today = '2026-12-16';
const UNC = '20000000-0000-4000-8000-000000000016';
const FOOD = '20000000-0000-4000-8000-000000000001';
// Made-up card statement in the prototype's shape (ROC dates, a currency column, a refund, an empty amount).
const sample = [
  '交易日期,入帳日期,消費明細,幣別,金額',
  '115/11/28,115/11/29,全家便利商店-信義店,TWD,89',
  '115/12/03,115/12/04,UBER EATS 台北,TWD,356',
  '115/12/03,115/12/04,UBER EATS 台北,TWD,356',
  '115/12/04,115/12/06,退款 家樂福 內湖店,TWD,-320',
  '115/12/06,115/12/07,麥當勞 南京店,TWD,',
  '115/12/06,115/12/07,Tokyo shop,JPY,1200',
  '115/12/20,115/12/21,Future row,TWD,10',
  `115/12/07,115/12/08,${'長'.repeat(205)},TWD,50`,
].join('\n');

function build(text = sample, currency = 'TWD') {
  const table = tableFrom(parseCsv(text), 0);
  const mapping = guessMapping(table.header, table.rows, today, currency);
  return { table, mapping, ...buildCandidates(table.rows, mapping, { today, currency, uncategorizedId: UNC }) };
}

describe('guessMapping', () => {
  it('picks the transaction date over the posting date, the amount and the description', () => {
    expect(build().mapping).toEqual({ date: 0, amount: 4, title: 2, income: -1, currency: 3 });
  });
  it('maps a bank statement with withdrawal and deposit columns', () => {
    const table = tableFrom(parseCsv('Date,Description,Withdrawal,Deposit,Balance\n2026/11/28,Cafe,145,,10000\n2026/11/29,Salary,,50000,60000\n2026/11/30,Bus fare,30,,59970'), 0);
    expect(guessMapping(table.header, table.rows, today, 'TWD')).toEqual({ date: 0, amount: 2, title: 1, income: 3, currency: -1 });
  });
  it.each([
    ['利用日,計上日,金額,内容\n2026/11/28,2026/11/30,1200,カフェ\n2026/11/29,2026/12/01,480,書店', { date: 0, amount: 2, title: 3 }],
    ['計上日,利用日,金額,内容\n2026/11/30,2026/11/28,1200,カフェ\n2026/12/01,2026/11/29,480,書店', { date: 1, amount: 2, title: 3 }],
    ['計上日,取引日,金額,内容\n2026/11/30,2026/11/28,1200,カフェ\n2026/12/01,2026/11/29,480,書店', { date: 1, amount: 2, title: 3 }],
  ])('picks the Japanese transaction date over the posting date in either order', (text, columns) => {
    const table = tableFrom(parseCsv(text), 0);
    expect(guessMapping(table.header, table.rows, today, 'JPY')).toEqual({ ...columns, income: -1, currency: -1 });
  });
  it('keys templates by header text and column count', () => {
    expect(templateKey(['a', 'b'])).toBe(templateKey([' a', 'b ']));
    expect(templateKey(['a', 'b'])).not.toBe(templateKey(['a', 'b', '']));
    expect(templateKey(['a', 'b'])).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('buildCandidates', () => {
  it('flags and ticks rows by the spec §5 rules', () => {
    const { candidates, stats } = build();
    expect(stats).toMatchObject({ roc: true, negative: true, negativeMeansExpense: false });
    expect(candidates.map(c => [c.row, c.occurred_on, c.amount_minor, c.flags, c.checked])).toEqual([
      [1, '2026-11-28', '8900', [], true],
      [2, '2026-12-03', '35600', [], true],
      [3, '2026-12-03', '35600', ['fileDuplicate'], false],
      [4, '2026-12-04', '32000', ['refund'], false],
      [5, '2026-12-06', '', ['amount'], false],
      [6, '2026-12-06', '120000', ['currency'], false],
      [7, '2026-12-20', '1000', ['futureDate'], false],
      [8, '2026-12-07', '5000', ['truncated'], true],
    ]);
    expect(candidates[0].title).toBe('全家便利商店-信義店');
    expect(candidates[7].title).toHaveLength(200);
    expect(selectedTotal(candidates)).toBe('49500');
  });
  it('reads mostly negative amounts as spending and positive ones as refunds', () => {
    const { candidates, stats } = build('Date,Memo,Amount\n2026-11-01,Cafe,-145\n2026-11-02,Bus,-30\n2026-11-03,Refund,30');
    expect(stats.negativeMeansExpense).toBe(true);
    expect(candidates.map(c => [c.amount_minor, c.flags])).toEqual([['14500', []], ['3000', []], ['3000', ['refund']]]);
  });
  it('marks deposits, decimals the currency lacks and unreadable dates', () => {
    const { candidates } = build('日付,内容,出金,入金\n2026/11/01,給与,,300000\n2026/11/02,カフェ,12.5,\nsometime,バス,210,', 'JPY');
    expect(candidates.map(c => c.flags)).toEqual([['amount', 'deposit'], ['precision'], ['date']]);
  });
});

describe('review list', () => {
  it('applies the server classification and unticks possible duplicates', () => {
    const { candidates } = build();
    const next = applyPreview(candidates, [
      { row: 1, category_id: FOOD, tag_ids: [], source: 'KEYWORD', reason_key: 'KEYWORD', reason_params: { keyword: '全家' } },
      { row: 2, category_id: FOOD, tag_ids: [], source: 'HISTORY', reason_key: 'HISTORY_EXACT', reason_params: { title: 'UBER EATS' },
        duplicate_of: { expense_id: '00000000-0000-4000-8000-000000000001', occurred_on: '2026-12-03', title: 'Uber Eats', amount_minor: '35600' } },
    ]);
    expect(next[0]).toMatchObject({ category_id: FOOD, source: 'KEYWORD', checked: true, flags: [] });
    expect(next[1]).toMatchObject({ source: 'HISTORY', checked: false, flags: ['existingDuplicate'], duplicate_of: { title: 'Uber Eats' } });
    expect(next[2]).toMatchObject({ category_id: UNC, reason_key: 'NONE' });
    expect(filterCandidates(next, 'attention', UNC).map(c => c.row)).toEqual([2, 3, 4, 5, 6, 7, 8]);
    expect(filterCandidates(next, 'uncategorized', UNC).map(c => c.row)).toEqual([3, 4, 5, 6, 7, 8]);
  });
  it('recomputes errors after an edit so a fixed row can be ticked', () => {
    const { candidates } = build();
    const missing = candidates[4];
    const fixed = editCandidate(missing, { amount_minor: '12000' }, today);
    expect(fixed.flags).toEqual([]);
    const future = editCandidate(candidates[6], { occurred_on: '2026-12-15', category_id: FOOD }, today);
    expect(future).toMatchObject({ flags: [], source: 'USER', reason_key: 'USER', category_id: FOOD });
    expect(editCandidate(candidates[0], { title: '  ' }, today)).toMatchObject({ flags: ['title'], checked: false });
    expect(editCandidate(candidates[5], { amount_minor: '100' }, today).flags).toEqual(['currency']);
    expect(editCandidate(candidates[7], { title: 'Short' }, today)).toMatchObject({ flags: [], checked: true });
  });
  it('sends only ticked rows without errors', () => {
    const { candidates } = build();
    const rows = writeRows([...candidates.slice(0, 2), { ...candidates[4], checked: true }]);
    expect(rows).toEqual([
      { occurred_on: '2026-11-28', title: '全家便利商店-信義店', amount_minor: '8900', category_id: UNC, tag_ids: [] },
      { occurred_on: '2026-12-03', title: 'UBER EATS 台北', amount_minor: '35600', category_id: UNC, tag_ids: [] },
    ]);
  });
});

describe('refused rows after a failed batch (fix round 4)', () => {
  it('maps the server indexes back to the sent rows, unticks them and blocks them until edited', () => {
    const { candidates } = build();
    const sent = sentCandidates(candidates);
    expect(sent.length).toBeGreaterThan(1);
    const { candidates: marked, rows } = markRejected(candidates, sent, [1, 99]);
    expect(rows).toEqual([sent[1].row]);
    const refused = marked.find(candidate => candidate.row === sent[1].row)!;
    expect(refused.flags).toContain('rejected');
    expect(refused.checked).toBe(false);
    expect(hasError(refused)).toBe(true);
    expect(writeRows(marked)).toHaveLength(sent.length - 1);
    const fixed = editCandidate(refused, { title: `${refused.title} 修正` }, today);
    expect(fixed.flags).not.toContain('rejected');
    expect(hasError(fixed)).toBe(false);
  });
});
