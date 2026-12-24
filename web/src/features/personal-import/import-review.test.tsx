import { cleanup, screen } from '@testing-library/react';
import { render } from '@/test/render-with-intl';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { parseCsv, tableFrom } from './csv-read';
import { guessMapping } from './import-mapping';
import { buildCandidates, type ImportCandidate } from './import-candidates';
import { ImportItem } from './import-review';
import type { TaxonomyTerm } from '@/shared/api/taxonomy-contracts';

// Import P1 review list: tick, open the editor, fix a row, change the category (spec §5). Made-up rows.
const today = '2026-12-16';
const UNC = '20000000-0000-4000-8000-000000000016';
const FOOD = '20000000-0000-4000-8000-000000000001';
const term = (id: string, name: string): TaxonomyTerm => ({ id, canonical_id: id, kind: 'CATEGORY', scope: 'SYSTEM', name, status: 'ACTIVE', version: 1 });
const categories = [term(UNC, '未分類'), term(FOOD, '飲食')];

function candidates() {
  const table = tableFrom(parseCsv('交易日期,摘要,金額\n2026/12/01,測試午餐,120\n2026/12/02,測試超市,'), 0);
  return buildCandidates(table.rows, guessMapping(table.header, table.rows, today, 'TWD'), { today, currency: 'TWD', uncategorizedId: UNC }).candidates;
}

function Harness({ initial, seen }: { initial: ImportCandidate; seen: ImportCandidate[] }) {
  const [candidate, setCandidate] = useState(initial);
  const [open, setOpen] = useState(false);
  return <ul><ImportItem candidate={candidate} open={open} onToggleOpen={() => setOpen(!open)} categories={categories} tags={[]}
    currency="TWD" today={today} disabled={false} onChange={next => { seen.push(next); setCandidate(next); }} /></ul>;
}

describe('ImportItem', () => {
  afterEach(cleanup);

  it('unticks a row and edits it in place', async () => {
    const seen: ImportCandidate[] = [];
    render(<Harness initial={candidates()[0]} seen={seen} />);
    const tick = screen.getByRole('checkbox', { name: '匯入「測試午餐」' });
    expect(tick).toBeChecked();
    await userEvent.click(tick);
    expect(tick).not.toBeChecked();
    const toggle = screen.getByRole('button', { name: '修改「測試午餐」' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.selectOptions(screen.getByLabelText('類別'), FOOD);
    expect(seen.at(-1)).toMatchObject({ category_id: FOOD, source: 'USER', reason_key: 'USER' });
    expect(screen.getByText('你選的')).toBeInTheDocument();
  });

  it('blocks a row without an amount until a valid amount is typed', async () => {
    render(<Harness initial={candidates()[1]} seen={[]} />);
    const tick = screen.getByRole('checkbox', { name: '匯入「測試超市」' });
    expect(tick).toBeDisabled();
    expect(screen.getByText('沒有金額')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '修改「測試超市」' }));
    const amount = screen.getByLabelText('金額（TWD）');
    await userEvent.type(amount, '12.345');
    expect(screen.getByText('請輸入符合幣別小數位數的正數金額。')).toBeInTheDocument();
    expect(amount).toHaveAttribute('aria-invalid', 'true');
    await userEvent.clear(amount);
    await userEvent.type(amount, '85');
    expect(amount).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('沒有金額')).not.toBeInTheDocument();
    expect(tick).toBeEnabled();
  });

  it('shows a refund row with a minus sign (fix round 4)', () => {
    const table = tableFrom(parseCsv('交易日期,摘要,金額\n2026/12/01,測試午餐,120\n2026/12/02,測試退款,-200'), 0);
    const refund = buildCandidates(table.rows, guessMapping(table.header, table.rows, today, 'TWD'), { today, currency: 'TWD', uncategorizedId: UNC }).candidates[1];
    expect(refund.amount_minor).toBe('20000');
    render(<Harness initial={refund} seen={[]} />);
    expect(screen.getByText('-$200')).toHaveClass('import-item__amount');
  });

  it('shows a refund from a sentence with a minus sign too (fix round 5)', () => {
    render(<Harness initial={{ ...candidates()[0], flags: ['refundOrIncome'], checked: false }} seen={[]} />);
    expect(screen.getByText('-$120')).toHaveClass('import-item__amount');
  });

  it('marks a row the server refused in red and keeps it unticked (fix round 4)', () => {
    const refused: ImportCandidate = { ...candidates()[0], flags: ['rejected'], checked: false };
    render(<Harness initial={refused} seen={[]} />);
    expect(screen.getByRole('checkbox', { name: '匯入「測試午餐」' })).toBeDisabled();
    expect(screen.getByRole('listitem')).toHaveAttribute('data-rejected', 'true');
    expect(screen.getByRole('listitem')).toHaveAttribute('id', `import-item-${refused.row}`);
    expect(screen.getByText('沒通過匯入檢查，請修改這筆')).toHaveAttribute('data-tone', 'error');
  });
});
