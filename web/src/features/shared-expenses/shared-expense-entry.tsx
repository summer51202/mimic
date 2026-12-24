"use client";
import { useTranslations } from 'next-intl';
import type { ComponentProps } from 'react';
import { appFetch } from '@/shared/api/app-fetch';
import { sharedTextSchema } from '@/shared/api/shared-text-contracts';
import { ExpenseEntryShell } from '../expense-form/expense-entry-shell';
import { today } from '../personal-expenses/personal-expense-form';
import { SharedExpenseForm } from './shared-expense-form';
import { sharedTextOutcome, type PayerNote, type SharedTextOutcome } from './shared-text-entry';

/** Sends one sentence to the AI (counts one use unless the request id was answered already). Reads only; nothing is recorded. */
async function requestSharedText(spaceId: string, body: { request_id: string; text: string; locale: string }) {
  const response = await appFetch<{ data: unknown }>(`/api/app/spaces/${spaceId}/shared-expenses/parse-text`, { method: 'POST', body: JSON.stringify(body) });
  return sharedTextSchema.parse(response.data);
}

/** Recording one shared expense, by form or by sentence. The sentence only fills the form; the usual button saves it. */
export function SharedExpenseEntry({ remaining, aiLimit, onUsed, onCancel, ...form }: {
  remaining: number; aiLimit: number; onUsed: (used: number) => void; onCancel: () => void;
} & Omit<ComponentProps<typeof SharedExpenseForm>, 'record' | 'lockKind' | 'onCorrection' | 'onDelete' | 'hidden' | 'notice' | 'onRecovery' | 'ref'>) {
  const { spaceId, currency, timezone, currentUserId, participants } = form;
  const entry = useTranslations('personal.entry');
  const p = useTranslations('personalImport');
  const t = useTranslations('shared');
  const payerNote = (payer: PayerNote) => payer.kind === 'matched' ? t('entry.payerMatched', { name: payer.name })
    : t(payer.kind === 'ambiguous' ? 'entry.payerAmbiguous' : 'entry.payerNotFound', { text: payer.text });

  return <ExpenseEntryShell scope="shared" spaceId={spaceId} formClassName="shared-form" remaining={remaining} aiLimit={aiLimit}
    archivedMessage={t('archived')} onUsed={onUsed} onCancel={onCancel} request={requestSharedText}
    receive={answer => {
      const outcome = sharedTextOutcome(answer, { today: today(timezone), currency, currentUserId, participants });
      if (outcome.kind === 'none') return { kind: 'error', message: p('text.empty') };
      if (outcome.kind === 'one') return { kind: 'filled', values: outcome.fill, filled: outcome };
      return { kind: 'result', result: outcome };
    }}
    renderResult={(result: Extract<SharedTextOutcome, { kind: 'many' | 'refund' }>) =>
      <p>{result.kind === 'many' ? t('entry.tooMany', { count: result.count }) : t('entry.refund')}</p>}
    renderFilled={(filled: Extract<SharedTextOutcome, { kind: 'one' }>) => <>
      <p>{entry('filled')}</p>
      {filled.notes.map(key => <p key={key}>{key === 'currency' ? p('review.flag.currency') : entry(key)}</p>)}
      {filled.payer && <p>{payerNote(filled.payer)}</p>}
    </>}
    renderForm={slot => <SharedExpenseForm {...form} {...slot} />} />;
}
