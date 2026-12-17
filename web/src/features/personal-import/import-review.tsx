"use client";
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { majorToMinorString } from '@/shared/finance/major-to-minor';
import { useFormatMoney } from '@/shared/i18n/format';
import { useFormatDay } from '@/shared/i18n/use-browser-clock';
import type { TaxonomyTerm } from '@/shared/api/taxonomy-contracts';
import { PixelButton } from '@/shared/ui/pixel-button';
import { TagChipFieldset } from '../expense-form/tag-chips';
import { minorToMajorText } from './csv-values';
import { editCandidate, hasError, isError, type CandidateEdit, type ImportCandidate } from './import-candidates';

/** Fix round 4: a refund row keeps its minus sign on screen (amount_minor itself stays positive). */
export function shownAmount(candidate: Pick<ImportCandidate, 'amount_minor' | 'flags'>) {
  return candidate.flags.includes('refund') ? `-${candidate.amount_minor}` : candidate.amount_minor;
}

/** One card of the review list (spec §3.4): tick, title, date, amount, category and tags, why, flags, "Edit". */
export function ImportItem({ candidate, open, onToggleOpen, onChange, categories, tags, currency, today, disabled }: {
  candidate: ImportCandidate; open: boolean; onToggleOpen: () => void; onChange: (next: ImportCandidate) => void;
  categories: TaxonomyTerm[]; tags: TaxonomyTerm[]; currency: string; today: string; disabled: boolean;
}) {
  const t = useTranslations('personalImport');
  const money = useFormatMoney();
  const formatDay = useFormatDay();
  const blocked = hasError(candidate);
  const categoryName = categories.find(term => term.id === candidate.category_id)?.name ?? t('review.uncategorized');
  const tagName = (id: string) => tags.find(term => term.id === id)?.name;
  const title = candidate.title || t('review.untitled');
  const editId = `import-edit-${candidate.row}`;
  return <li className="import-item" id={`import-item-${candidate.row}`} data-checked={candidate.checked} data-blocked={blocked || undefined}
    data-rejected={candidate.flags.includes('rejected') || undefined}>
    <input type="checkbox" className="import-item__check" checked={candidate.checked} disabled={blocked || disabled}
      aria-label={t('review.include', { title })} aria-describedby={`import-why-${candidate.row}`}
      onChange={event => onChange({ ...candidate, checked: event.target.checked })} />
    <div className="import-item__main">
      <p className="import-item__line1"><span className="import-item__title">{title}</span>
        <span className="import-item__date">{candidate.occurred_on ? formatDay(candidate.occurred_on) : t('review.noDate')}</span></p>
      <p className="import-item__line2"><span className="import-chip">{categoryName}</span>
        {candidate.tag_ids.map(id => tagName(id) && <span className="import-chip" key={id}>{tagName(id)}</span>)}
        <span className="import-badge" data-source={candidate.source}>{t(`review.source.${candidate.source}`)}</span></p>
      <p className="import-item__why" id={`import-why-${candidate.row}`}>
        <span>{t(`review.reason.${candidate.reason_key}`, candidate.reason_params)}</span>
        {candidate.flags.map(flag => <span key={flag} className="import-badge" data-tone={isError(flag) ? 'error' : 'warning'}>{t(`review.flag.${flag}`)}</span>)}
        {candidate.duplicate_of && <span className="import-item__duplicate">{t('review.duplicateOf', {
          title: candidate.duplicate_of.title, amount: money(candidate.duplicate_of.amount_minor, currency), date: formatDay(candidate.duplicate_of.occurred_on) })}</span>}
      </p>
    </div>
    <strong className="import-item__amount">{candidate.amount_minor ? money(shownAmount(candidate), currency) : t('review.noAmount')}</strong>
    <PixelButton emphasis="ghost" type="button" className="import-item__edit-toggle" aria-expanded={open} aria-controls={editId}
      aria-label={t('review.editLabel', { title })} disabled={disabled} onClick={onToggleOpen}>{open ? t('review.collapse') : t('review.edit')}</PixelButton>
    {open && <ImportItemEditor id={editId} candidate={candidate} onChange={onChange} categories={categories} tags={tags} currency={currency} today={today} />}
  </li>;
}

function ImportItemEditor({ id, candidate, onChange, categories, tags, currency, today }: {
  id: string; candidate: ImportCandidate; onChange: (next: ImportCandidate) => void;
  categories: TaxonomyTerm[]; tags: TaxonomyTerm[]; currency: string; today: string;
}) {
  const t = useTranslations('personalImport');
  const [amountText, setAmountText] = useState(candidate.amount_minor ? minorToMajorText(candidate.amount_minor, currency) : '');
  const [amountInvalid, setAmountInvalid] = useState(false);
  const apply = (edit: CandidateEdit) => onChange(editCandidate(candidate, edit, today));
  const field = (name: string) => `${id}-${name}`;
  return <div className="import-item__editor" id={id}>
    <label className="pixel-field" htmlFor={field('title')}>{t('review.fields.title')}
      <input id={field('title')} className="pixel-field__input" type="text" maxLength={200} value={candidate.title}
        onChange={event => apply({ title: event.target.value })} /></label>
    <label className="pixel-field" htmlFor={field('date')}>{t('review.fields.date')}
      <input id={field('date')} className="pixel-field__input" type="date" max={today} value={candidate.occurred_on}
        onChange={event => apply({ occurred_on: event.target.value })} /></label>
    <label className="pixel-field" htmlFor={field('amount')}>{t('review.fields.amount', { currency })}
      <input id={field('amount')} className="pixel-field__input" type="text" inputMode="decimal" value={amountText}
        aria-invalid={amountInvalid || undefined} aria-describedby={amountInvalid ? field('amount-error') : undefined}
        onChange={event => {
          setAmountText(event.target.value);
          let minor: string | null = null;
          try { minor = majorToMinorString(event.target.value, currency); } catch { minor = null; }
          setAmountInvalid(minor === null && event.target.value.trim() !== '');
          apply({ amount_minor: minor });
        }} />
      {amountInvalid && <span className="import-field-error" id={field('amount-error')}>{t('review.invalidAmount')}</span>}</label>
    <label className="pixel-field" htmlFor={field('category')}>{t('review.fields.category')}
      <select id={field('category')} className="pixel-field__input" value={candidate.category_id}
        onChange={event => apply({ category_id: event.target.value })}>
        {!categories.some(term => term.id === candidate.category_id) && <option value={candidate.category_id}>{t('review.uncategorized')}</option>}
        {categories.map(term => <option key={term.id} value={term.id}>{term.name}</option>)}
      </select></label>
    <div className="import-item__tags">
      <TagChipFieldset legend={t('review.fields.tags')} tags={tags} selected={candidate.tag_ids}
        onToggle={tagId => apply({ tag_ids: candidate.tag_ids.includes(tagId) ? candidate.tag_ids.filter(x => x !== tagId) : [...candidate.tag_ids, tagId] })} />
    </div>
    <div className="import-item__original"><span className="import-item__original-label">{t('review.fields.original')}</span>
      <span>{candidate.original || t('review.untitled')}</span></div>
  </div>;
}
