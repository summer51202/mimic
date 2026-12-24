import { IntlTestProvider, render } from "@/test/render-with-intl";
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaxonomyPicker } from './taxonomy-picker';
const mocks = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock('@/shared/api/app-fetch', () => ({ appFetch: mocks.call }));
const id = '20000000-0000-4000-8000-000000000001';
describe('TaxonomyPicker', () => {
  afterEach(() => { cleanup(); mocks.call.mockReset(); });
  it('shows recent suggestions and selects a category without adding a transaction', async () => {
    mocks.call.mockImplementation(async (path: string) => ({ data: { terms: path.includes('kind=CATEGORY') ? [{ id, canonical_id: id, name: '餐飲', kind: 'CATEGORY', scope: 'SYSTEM', status: 'ACTIVE', version: 1 }] : [], recent_ids: [id], frequent_ids: [], context_ids: [] } }));
    const change = vi.fn();
    render(<TaxonomyPicker spaceId={id} categoryId="" tagIds={[]} onChange={change} />);
    await screen.findByRole('option', { name: /餐飲/ });
    expect(screen.getByRole('option', { name: /餐飲/ })).toHaveTextContent('最近');
    await userEvent.selectOptions(screen.getByLabelText('類別'), id);
    expect(change).toHaveBeenCalledWith(id, []);
    await waitFor(() => expect(mocks.call.mock.calls.every(call => call[1].method === 'GET')).toBe(true));
  });
  it('lists "uncategorized" once, and shows a record that carries the system one on it', async () => {
    const none = '20000000-0000-4000-8000-000000000016';
    mocks.call.mockImplementation(async (path: string) => ({ data: { terms: path.includes('kind=CATEGORY') ? [
      { id, canonical_id: id, name: '餐飲', kind: 'CATEGORY', scope: 'SYSTEM', status: 'ACTIVE', version: 1 },
      { id: none, canonical_id: none, name: '未分類', kind: 'CATEGORY', scope: 'SYSTEM', status: 'ACTIVE', version: 1 }] : [], recent_ids: [none], frequent_ids: [], context_ids: [] } }));
    const change = vi.fn(); const named = vi.fn();
    render(<TaxonomyPicker spaceId={id} categoryId={none} tagIds={[]} onChange={change} onCategoryNameChange={named} />);
    await screen.findByRole('option', { name: /餐飲/ });
    expect(screen.getAllByRole('option', { name: /未分類/ })).toHaveLength(1);
    expect(screen.getByLabelText('類別')).toHaveValue('');
    expect(named).toHaveBeenLastCalledWith('');
    // Nothing is changed by looking: the record keeps its id until another category is picked.
    expect(change).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('搜尋類別'), '未分類');
    expect(screen.queryByRole('button', { name: /新增類別/ })).not.toBeInTheDocument();
  });
  it('asks for system terms in the interface language (fix round 4)', async () => {
    mocks.call.mockResolvedValue({ data: { terms: [], recent_ids: [], frequent_ids: [], context_ids: [] } });
    render(<TaxonomyPicker spaceId={id} categoryId="" tagIds={[]} onChange={vi.fn()} />, {
      wrapper: ({ children }) => <IntlTestProvider locale="ja">{children}</IntlTestProvider> });
    await waitFor(() => expect(mocks.call).toHaveBeenCalledTimes(2));
    expect(mocks.call.mock.calls.map(call => call[0])).toEqual([
      `/api/app/spaces/${id}/taxonomy?kind=CATEGORY&locale=ja`, `/api/app/spaces/${id}/taxonomy?kind=TAG&locale=ja`]);
  });
  it('offers custom creation only after a search has no matching choice', async () => {
    mocks.call.mockResolvedValue({ data: { terms: [], recent_ids: [], frequent_ids: [], context_ids: [] } });
    render(<TaxonomyPicker spaceId={id} categoryId="" tagIds={[]} onChange={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /新增類別/ })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('搜尋類別'), '特殊支出');
    expect(await screen.findByRole('button', { name: '新增類別「特殊支出」' })).toBeVisible();
  });
  it('names an archived historical category while preserving its original id', async () => {
    mocks.call.mockResolvedValue({ data: { terms: [], recent_ids: [], frequent_ids: [], context_ids: [] } });
    render(<TaxonomyPicker spaceId={id} categoryId={id} tagIds={[]} onChange={vi.fn()} historicalTerms={[
      { id, canonical_id: id, kind: 'CATEGORY', scope: 'PERSONAL', status: 'ARCHIVED', name: '舊旅遊', version: 2 },
    ]} />);
    expect(await screen.findByRole('option', { name: /舊旅遊/ })).toHaveValue(id);
  });
  describe('tag chips (V1)', () => {
    const tag = (n: number) => { const tagId = `20000000-0000-4000-8000-${String(100 + n).padStart(12, '0')}`;
      return { id: tagId, canonical_id: tagId, name: `標籤${n}`, kind: 'TAG' as const, scope: 'PERSONAL' as const, status: 'ACTIVE' as const, version: 1 }; };
    function serve(tags: ReturnType<typeof tag>[]) {
      mocks.call.mockImplementation(async (path: string) => ({ data: { terms: path.includes('kind=TAG') ? tags : [], recent_ids: [], frequent_ids: [], context_ids: [] } }));
    }
    it('keeps checkbox semantics and toggles from anywhere on the chip, keyboard included', async () => {
      serve([tag(1)]);
      const change = vi.fn();
      const { rerender } = render(<TaxonomyPicker spaceId={id} categoryId="" tagIds={[]} onChange={change} />);
      const box = await screen.findByRole('checkbox', { name: '標籤1' });
      const chip = box.closest('label')!;
      expect(chip).toHaveClass('taxonomy-tag-chip');
      expect(chip).toHaveAttribute('data-checked', 'false');
      await userEvent.click(screen.getByText('標籤1'));
      expect(change).toHaveBeenLastCalledWith('', [tag(1).id]);
      rerender(<TaxonomyPicker spaceId={id} categoryId="" tagIds={[tag(1).id]} onChange={change} />);
      expect(box).toBeChecked();
      expect(chip).toHaveAttribute('data-checked', 'true');
      box.focus();
      await userEvent.keyboard(' ');
      expect(change).toHaveBeenLastCalledWith('', []);
    });
    it('keeps the 20-tag limit and historical tags', async () => {
      const tags = Array.from({ length: 21 }, (_, index) => tag(index + 1));
      serve(tags);
      const historical = '20000000-0000-4000-8000-000000000999';
      const chosen = [...tags.slice(0, 19).map(item => item.id), historical];
      const change = vi.fn();
      render(<TaxonomyPicker spaceId={id} categoryId="" tagIds={chosen} onChange={change} historicalTerms={[{ ...tag(999), id: historical, canonical_id: historical, name: '舊標籤', status: 'ARCHIVED' }]} />);
      expect(await screen.findByRole('checkbox', { name: '標籤20' })).toBeDisabled();
      expect(screen.getByRole('checkbox', { name: '標籤1' })).toBeEnabled();
      const old = screen.getByRole('checkbox', { name: '舊標籤（歷史）' });
      expect(old).toBeChecked();
      await userEvent.click(old);
      expect(change).toHaveBeenLastCalledWith('', chosen.filter(item => item !== historical));
    });
  });
});
