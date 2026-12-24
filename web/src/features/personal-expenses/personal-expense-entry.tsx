"use client";
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentProps } from 'react';
import { AppClientError } from '@/shared/api/app-fetch';
import { DraftRecovery } from '@/shared/drafts/draft-recovery';
import type { DraftLoadResult } from '@/shared/drafts/expense-draft';
import { useFormatDay } from '@/shared/i18n/use-browser-clock';
import { PixelButton } from '@/shared/ui/pixel-button';
import { loadDraft, saveDraft } from '../personal-import/import-storage';
import { aiErrorKey, loadNoticeSeen, loadText, saveNoticeSeen, saveText, textCandidates, textName, type TextRow } from '../personal-import/import-text';
import { TextEntryFields, textReady } from '../personal-import/import-text-step';
import { requestTextRows } from '../personal-import/parse-text-request';
import '../personal-import/personal-import.css';
import { PersonalExpenseForm, today, type PersonalExpenseFormHandle } from './personal-expense-form';
import './personal-expense-entry.css';
import { loadEntryMode, loadTextSeen, saveEntryMode, saveTextSeen, textOutcome, type EntryMode, type TextOutcome } from './text-entry';
import { useOnline } from './use-online';

const noSubscription = () => () => undefined;
type Filled = Extract<TextOutcome, { kind: 'one' }>;
type Result = { kind: 'refund' } | { kind: 'many'; rows: TextRow[]; unfinished: boolean };

/**
 * Import P2.1: recording one expense, by form or by sentence. The sentence uses the import P2 fields and endpoint; one expense
 * fills the form and is saved the usual way, several go to the import review list without asking the AI again.
 * The form stays mounted (hidden) under the sentence, so typed values and its draft are kept.
 */
export function PersonalExpenseEntry({ startWithText, remaining, aiLimit, onUsed, onCancel, ...form }: {
  /** Opened from the app shortcut: start on the sentence with the cursor in the box. */
  startWithText: boolean; remaining: number; aiLimit: number; onUsed: (used: number) => void; onCancel: () => void;
} & Omit<ComponentProps<typeof PersonalExpenseForm>, 'record' | 'onReload' | 'onDelete' | 'hidden' | 'notice' | 'onRecovery' | 'ref'>) {
  const { spaceId, currency, timezone } = form;
  const t = useTranslations('personal.entry');
  const p = useTranslations('personalImport');
  const cancel = useTranslations('expenseForm')('cancel');
  const storageError = useTranslations('personal.expense')('storageError');
  const locale = useLocale();
  const formatDay = useFormatDay();
  const router = useRouter();
  const online = useOnline();
  const storedMode = useSyncExternalStore<EntryMode>(noSubscription, loadEntryMode, () => 'form');
  const textSeen = useSyncExternalStore(noSubscription, loadTextSeen, () => true);
  const storedNotice = useSyncExternalStore(noSubscription, loadNoticeSeen, () => false);
  const storedText = useSyncExternalStore(noSubscription, () => loadText(spaceId), () => '');
  const [chosen, setChosen] = useState<EntryMode | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<{ text: string; requestId: string } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [filled, setFilled] = useState<Filled | null>(null);
  const [recovery, setRecovery] = useState<DraftLoadResult | null>(null);
  const formHandle = useRef<PersonalExpenseFormHandle>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const note = useRef<HTMLDivElement>(null);
  const fields = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);

  const text = typed ?? storedText;
  const seen = storedNotice || acknowledged;
  const wanted = chosen ?? (startWithText ? 'text' : storedMode);
  // Offline falls back to the form, unless the reader is already writing.
  const mode: EntryMode = wanted === 'text' && (online || chosen === 'text') ? 'text' : 'form';
  const ready = textReady({ text, seen, remaining, online, busy }) && !recovery;

  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (mode === 'text') saveTextSeen(); }, [mode]);
  // The dialog moves focus to its first control when it opens; the microtask runs after that.
  useEffect(() => { if (startWithText) queueMicrotask(() => box.current?.focus()); }, [startWithText]);
  useEffect(() => { if (result || filled) note.current?.focus(); }, [result, filled]);
  // On a small phone the message sits below the visible part of the fields.
  useEffect(() => { if (error) fields.current?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: 'nearest' }); }, [error]);

  function choose(next: EntryMode) { setChosen(next); saveEntryMode(next); }
  function write(value: string) {
    setTyped(value); setChosen('text'); setError(null); setResult(null); saveText(spaceId, value);
  }

  async function organize() {
    if (!ready) return;
    // The same sentence keeps its request id, so a retry is not counted twice.
    const current = attempt?.text === text ? attempt : { text, requestId: crypto.randomUUID() };
    setAttempt(current); setTyped(text); setChosen('text'); saveEntryMode('text'); setBusy(true); setError(null); setResult(null);
    try {
      const { rows, usage } = await requestTextRows(spaceId, { request_id: current.requestId, text, locale });
      onUsed(usage.used);
      if (!mounted.current) return;
      const outcome = textOutcome(rows, { today: today(timezone), currency });
      if (outcome.kind === 'none') setError(p('text.empty'));
      else if (outcome.kind === 'refund') setResult({ kind: 'refund' });
      else if (outcome.kind === 'many') setResult({ kind: 'many', rows: outcome.rows, unfinished: loadDraft(spaceId) !== null });
      else {
        formHandle.current?.fill(outcome.fill);
        saveText(spaceId, ''); setFilled(outcome); setChosen('form');
      }
    } catch (caught) {
      const key = aiErrorKey(caught instanceof AppClientError ? caught.code : '');
      if (key === 'limit') onUsed(aiLimit);
      setError(key === 'archived' ? p('archived') : p(`ai.errors.${key}`));
    } finally { setBusy(false); }
  }

  /** Hands the rows to the import page through its own saved list, so the AI is not asked again. */
  function openReview(rows: TextRow[]) {
    saveDraft(spaceId, { version: 1, kind: 'TEXT', fileName: textName(text), encoding: 'UTF-8', candidates: textCandidates(rows, text),
      filter: 'all', previewFailed: false, attempt: null, fresh: true });
    if (!loadDraft(spaceId)?.fresh) { setError(storageError); return; }
    saveText(spaceId, '');
    router.push(`/app/personal/import?space=${spaceId}&mode=text`);
  }

  const offlineHint = !online && mode === 'form';
  const many = result?.kind === 'many' ? result : null;
  return <>
    <div className="expense-entry">
      <div className="expense-entry__modes" role="group" aria-label={t('modeLabel')}>
        <button type="button" className="pixel-choice" aria-pressed={mode === 'form'} disabled={busy} onClick={() => choose('form')}>{t('form')}</button>
        <button type="button" className="pixel-choice" aria-pressed={mode === 'text'} disabled={busy || offlineHint}
          aria-describedby={offlineHint ? 'expense-entry-offline' : undefined} onClick={() => choose('text')}>{t('text')}
          {mode === 'form' && !textSeen && <> <span className="expense-entry__new">{t('new')}</span></>}</button>
      </div>
      {offlineHint && <p className="expense-entry__offline" id="expense-entry-offline">{p('ai.offline')}</p>}
    </div>
    {mode === 'text' && <form className="personal-form expense-form" aria-label={t('textLabel')} data-dirty={text.trim() ? 'true' : undefined}
      onSubmit={event => { event.preventDefault(); void organize(); }}>
      <div className="expense-form__fields" ref={fields}>
        {recovery && <DraftRecovery load={recovery} reviewed={false} onDiscard={() => formHandle.current?.discardDraft()}
          onReview={() => { formHandle.current?.reviewDraft(); setChosen('form'); }} />}
        <TextEntryFields text={text} onText={write} busy={busy} remaining={remaining} seen={seen} online={online} error={error}
          workingNote={t('working')} inputRef={box} onSeen={() => { setAcknowledged(true); saveNoticeSeen(); box.current?.focus(); }} />
        {result && <div className="import-note" ref={note} tabIndex={-1}>
          {many ? <p>{t('many', { count: many.rows.length })}</p> : <p>{t('refund')}</p>}
          {many?.unfinished && <><p>{t('unfinished')}</p>
            <Link className="mimic-text-button" href={`/app/personal/import?space=${spaceId}`}>{t('openUnfinished')}</Link></>}
        </div>}
      </div>
      <div className="import-actions">
        <PixelButton emphasis="secondary" type="button" onClick={onCancel}>{cancel}</PixelButton>
        {many ? <PixelButton key="review" emphasis="primary" type="button" onClick={() => openReview(many.rows)}>{t('toReview')}</PixelButton>
          : <PixelButton key="organize" emphasis="primary" type="submit" disabled={!ready}>{busy ? p('text.working') : t('submit')}</PixelButton>}
      </div>
    </form>}
    <PersonalExpenseForm {...form} ref={formHandle} hidden={mode === 'text'} onRecovery={setRecovery}
      notice={filled && <div className="import-note" ref={note} tabIndex={-1}>
        <p>{t('filled')}</p>
        {filled.notes.map(key => <p key={key}>{key === 'currency' ? p('review.flag.currency') : t(key)}</p>)}
        {filled.duplicate && <p>{filled.duplicate.today ? t('duplicateToday') : t('duplicateOn', { date: formatDay(filled.duplicate.date) })}</p>}
      </div>} />
  </>;
}
