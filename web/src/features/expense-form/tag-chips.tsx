"use client";
import type { ReactNode } from 'react';
import './expense-form.css';

/** The API accepts at most 20 tags on an expense or a personal reference. */
export const maxTagSelections = 20;

/** True when `id` is not chosen and choosing it would pass the 20-tag limit. */
export function tagLimitReached(selected: readonly string[], id: string) {
  return !selected.includes(id) && selected.length >= maxTagSelections;
}

/**
 * One tag as a whole-chip toggle. The checkbox stays in the accessibility tree and the tab order
 * (visually hidden by `.taxonomy-tags`), so Space toggles it and screen readers hear a checkbox.
 */
export function TagChip({ checked, disabled, onChange, children }: {
  checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void; children: ReactNode;
}) {
  return <label className="taxonomy-tag-chip" data-checked={checked}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
    <span className="taxonomy-tag-chip__mark" aria-hidden="true" />
    <span>{children}</span>
  </label>;
}

/** The wrapping row of chips. */
export function TagChips({ children }: { children: ReactNode }) {
  return <div className="taxonomy-tags">{children}</div>;
}

/** A labelled group of tag chips for forms without the taxonomy picker (personal references). */
export function TagChipFieldset({ legend, tags, selected, onToggle, disabled = false }: {
  legend: ReactNode;
  tags: readonly { id: string; name: string }[];
  selected: readonly string[];
  onToggle: (id: string) => void;
  disabled?: boolean;
}) {
  return <fieldset className="tag-chip-fieldset">
    <legend>{legend}</legend>
    <TagChips>
      {tags.map(tag => <TagChip key={tag.id} checked={selected.includes(tag.id)}
        disabled={disabled || tagLimitReached(selected, tag.id)} onChange={() => onToggle(tag.id)}>{tag.name}</TagChip>)}
    </TagChips>
  </fieldset>;
}
