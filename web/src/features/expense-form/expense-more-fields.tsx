"use client";
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

/** Category, tags and note behind a keyboard-operable "More" disclosure; the summary line names what is chosen. */
export function ExpenseMoreFields({ open, onOpenChange, categoryName, tagCount, hasNote, children }: {
  open: boolean; onOpenChange: (open: boolean) => void;
  categoryName?: string; tagCount: number; hasNote: boolean; children: ReactNode;
}) {
  const t = useTranslations('expenseForm');
  const parts = [
    ...(categoryName ? [t('moreCategory', { name: categoryName })] : []),
    ...(tagCount > 0 ? [t('moreTags', { count: tagCount })] : []),
    ...(hasNote ? [t('moreNote')] : []),
  ];
  return <details className="expense-more" open={open} onToggle={event => {
    const next = event.currentTarget.open;
    if (next !== open) onOpenChange(next);
  }}>
    <summary className="expense-more__summary">
      <span className="expense-more__label">{t('more')}</span>
      <span className="expense-more__current">{parts.length ? parts.join(' · ') : t('moreEmpty')}</span>
    </summary>
    <div className="expense-more__body">{children}</div>
  </details>;
}
