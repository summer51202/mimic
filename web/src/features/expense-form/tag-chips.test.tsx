import { render } from "@/test/render-with-intl";
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { maxTagSelections, TagChip, TagChipFieldset, TagChips, tagLimitReached } from './tag-chips';

afterEach(cleanup);
const tag = (n: number) => ({ id: `t-${n}`, name: `標籤${n}` });

describe('shared tag chips', () => {
  it('renders a whole-chip label around a real checkbox', async () => {
    const change = vi.fn();
    render(<TagChips><TagChip checked={false} onChange={change}>旅行</TagChip></TagChips>);
    const box = screen.getByRole('checkbox', { name: '旅行' });
    const chip = box.closest('label')!;
    expect(chip).toHaveClass('taxonomy-tag-chip');
    expect(chip).toHaveAttribute('data-checked', 'false');
    expect(chip.parentElement).toHaveClass('taxonomy-tags');
    expect(chip.querySelector('.taxonomy-tag-chip__mark')).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(screen.getByText('旅行'));
    expect(change).toHaveBeenLastCalledWith(true);
  });

  it('toggles from the keyboard and names the group with a legend', async () => {
    const toggle = vi.fn();
    render(<TagChipFieldset legend="私人標籤" tags={[tag(1), tag(2)]} selected={['t-1']} onToggle={toggle} />);
    const group = screen.getByRole('group', { name: '私人標籤' });
    expect(group).toHaveClass('tag-chip-fieldset');
    const first = screen.getByRole('checkbox', { name: '標籤1' });
    expect(first).toBeChecked();
    expect(first.closest('label')).toHaveAttribute('data-checked', 'true');
    first.focus();
    await userEvent.keyboard(' ');
    expect(toggle).toHaveBeenLastCalledWith('t-1');
    await userEvent.tab();
    expect(screen.getByRole('checkbox', { name: '標籤2' })).toHaveFocus();
  });

  it('locks unchosen tags at the 20-tag limit but lets chosen ones be removed', () => {
    const tags = Array.from({ length: 21 }, (_, index) => tag(index + 1));
    const selected = tags.slice(0, maxTagSelections).map(({ id }) => id);
    render(<TagChipFieldset legend="私人標籤" tags={tags} selected={selected} onToggle={vi.fn()} />);
    expect(screen.getByRole('checkbox', { name: '標籤21' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: '標籤1' })).toBeEnabled();
    expect(tagLimitReached(selected, 't-21')).toBe(true);
    expect(tagLimitReached(selected, 't-1')).toBe(false);
    expect(tagLimitReached(selected.slice(1), 't-21')).toBe(false);
  });

  it('disables every chip while the form is busy', () => {
    render(<TagChipFieldset legend="私人標籤" tags={[tag(1)]} selected={[]} onToggle={vi.fn()} disabled />);
    expect(screen.getByRole('checkbox', { name: '標籤1' })).toBeDisabled();
  });
});
