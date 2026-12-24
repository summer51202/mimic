"use client";
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ComponentProps } from 'react';
import { useFormatDay } from '@/shared/i18n/use-browser-clock';
import { PixelButton } from '@/shared/ui/pixel-button';
import { ExpenseEntryShell, type EntryOutcome } from '../expense-form/expense-entry-shell';
import { loadDraft, saveDraft } from '../personal-import/import-storage';
import { saveText, textCandidates, textName, type TextRow } from '../personal-import/import-text';
import { requestTextRows } from '../personal-import/parse-text-request';
import { PersonalExpenseForm, today, type ExpenseFill } from './personal-expense-form';
import { textOutcome, type TextOutcome } from './text-entry';

type Filled = Extract<TextOutcome, { kind: 'one' }>;
type Result = { kind: 'refund' } | { kind: 'many'; rows: TextRow[]; unfinished: boolean };

/**
 * Import P2.1: recording one expense, by form or by sentence. The sentence uses the import P2 fields and endpoint; one expense
 * fills the form and is saved the usual way, several go to the import review list without asking the AI again.
 */
export function PersonalExpenseEntry({ startWithText, remaining, aiLimit, onUsed, onCancel, ...form }: {
  /** Opened from the app shortcut: start on the sentence with the cursor in the box. */
  startWithText: boolean; remaining: number; aiLimit: number; onUsed: (used: number) => void; onCancel: () => void;
} & Omit<ComponentProps<typeof PersonalExpenseForm>, 'record' | 'onReload' | 'onDelete' | 'hidden' | 'notice' | 'onRecovery' | 'ref'>) {
  const { spaceId, currency, timezone } = form;
  const t = useTranslations('personal.entry');
  const p = useTranslations('personalImport');
  const storageError = useTranslations('personal.expense')('storageError');
  const formatDay = useFormatDay();
  const router = useRouter();

  /** Hands the rows to the import page through its own saved list, so the AI is not asked again. */
  function openReview(rows: TextRow[], text: string, setError: (message: string) => void) {
    saveDraft(spaceId, { version: 1, kind: 'TEXT', fileName: textName(text), encoding: 'UTF-8', candidates: textCandidates(rows, text),
      filter: 'all', previewFailed: false, attempt: null, fresh: true });
    if (!loadDraft(spaceId)?.fresh) { setError(storageError); return; }
    saveText(spaceId, '');
    router.push(`/app/personal/import?space=${spaceId}&mode=text`);
  }

  return <ExpenseEntryShell scope="personal" spaceId={spaceId} formClassName="personal-form" startWithText={startWithText} remaining={remaining} aiLimit={aiLimit}
    archivedMessage={p('archived')} onUsed={onUsed} onCancel={onCancel} request={requestTextRows}
    receive={({ rows }): EntryOutcome<Result, Filled, ExpenseFill> => {
      const outcome = textOutcome(rows, { today: today(timezone), currency });
      if (outcome.kind === 'none') return { kind: 'error', message: p('text.empty') };
      if (outcome.kind === 'one') return { kind: 'filled', values: outcome.fill, filled: outcome };
      return { kind: 'result', result: outcome.kind === 'refund' ? { kind: 'refund' } : { kind: 'many', rows: outcome.rows, unfinished: loadDraft(spaceId) !== null } };
    }}
    renderResult={(result: Result) => <>
      {result.kind === 'many' ? <p>{t('many', { count: result.rows.length })}</p> : <p>{t('refund')}</p>}
      {result.kind === 'many' && result.unfinished && <><p>{t('unfinished')}</p>
        <Link className="mimic-text-button" href={`/app/personal/import?space=${spaceId}`}>{t('openUnfinished')}</Link></>}
    </>}
    renderAction={(result, { text, setError }) => result.kind === 'many'
      && <PixelButton key="review" emphasis="primary" type="button" onClick={() => openReview(result.rows, text, setError)}>{t('toReview')}</PixelButton>}
    renderFilled={(filled: Filled) => <>
      <p>{t('filled')}</p>
      {filled.notes.map(key => <p key={key}>{key === 'currency' ? p('review.flag.currency') : t(key)}</p>)}
      {filled.duplicate && <p>{filled.duplicate.today ? t('duplicateToday') : t('duplicateOn', { date: formatDay(filled.duplicate.date) })}</p>}
    </>}
    renderForm={slot => <PersonalExpenseForm {...form} {...slot} />} />;
}
