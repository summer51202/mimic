"use client";
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { AppClientError } from '@/shared/api/app-fetch';
import { DraftRecovery } from '@/shared/drafts/draft-recovery';
import type { DraftLoadResult } from '@/shared/drafts/expense-draft';
import { PixelButton } from '@/shared/ui/pixel-button';
import { aiErrorKey, loadNoticeSeen, loadText, saveNoticeSeen, saveText } from '../personal-import/import-text';
import { TextEntryFields, textReady } from '../personal-import/import-text-step';
import '../personal-import/personal-import.css';
import '../personal-expenses/personal-expense-entry.css';
import { loadEntryMode, loadTextSeen, saveEntryMode, saveTextSeen, type EntryMode, type EntryScope } from '../personal-expenses/text-entry';
import { useOnline } from '../personal-expenses/use-online';

const noSubscription = () => () => undefined;

/** What the form under the sentence lets the shell do. */
export interface EntryFormHandle<V> { fill: (values: V) => void; reviewDraft: () => void; discardDraft: () => void }
/** To pass on to the form: it stays mounted (hidden) under the sentence, so typed values and its draft are kept. */
export interface EntryFormSlot<V> { ref: Ref<EntryFormHandle<V>>; hidden: boolean; notice: ReactNode; onRecovery: (load: DraftLoadResult | null) => void }
/** What an answer becomes: a message, something to show under the sentence, or a filled form. */
export type EntryOutcome<R, F, V> = { kind: 'error'; message: string } | { kind: 'result'; result: R } | { kind: 'filled'; values: V; filled: F };

/**
 * "Fill in a form | use a sentence" for one new expense (import P2.1), shared by the personal and the shared chest. It holds the
 * choice, the sentence and the AI request; the caller decides what an answer means and brings the form.
 */
export function ExpenseEntryShell<A extends { usage: { used: number } }, R, F, V>({ scope, spaceId, formClassName, startWithText = false, remaining, aiLimit,
  archivedMessage, onUsed, onCancel, request, receive, renderResult, renderAction, renderFilled, renderForm }: {
  /** The choice and the "new" badge are remembered per scope. */
  scope: EntryScope; spaceId: string; formClassName: string;
  /** Start on the sentence with the cursor in the box. */
  startWithText?: boolean;
  remaining: number; aiLimit: number; archivedMessage: string; onUsed: (used: number) => void; onCancel: () => void;
  request: (spaceId: string, body: { request_id: string; text: string; locale: string }) => Promise<A>;
  receive: (answer: A) => EntryOutcome<R, F, V>;
  renderResult: (result: R) => ReactNode;
  /** Replaces "Organize" while a result is shown. */
  renderAction?: (result: R, entry: { text: string; setError: (message: string) => void }) => ReactNode;
  renderFilled: (filled: F) => ReactNode;
  renderForm: (slot: EntryFormSlot<V>) => ReactNode;
}) {
  const t = useTranslations('personal.entry');
  const p = useTranslations('personalImport');
  const cancel = useTranslations('expenseForm')('cancel');
  const locale = useLocale();
  const online = useOnline();
  const storedMode = useSyncExternalStore<EntryMode>(noSubscription, () => loadEntryMode(scope), () => 'form');
  const textSeen = useSyncExternalStore(noSubscription, () => loadTextSeen(scope), () => true);
  const storedNotice = useSyncExternalStore(noSubscription, loadNoticeSeen, () => false);
  const storedText = useSyncExternalStore(noSubscription, () => loadText(spaceId), () => '');
  const [chosen, setChosen] = useState<EntryMode | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<{ text: string; requestId: string } | null>(null);
  const [result, setResult] = useState<{ value: R } | null>(null);
  const [filled, setFilled] = useState<{ value: F } | null>(null);
  const [recovery, setRecovery] = useState<DraftLoadResult | null>(null);
  const formHandle = useRef<EntryFormHandle<V>>(null);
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
  useEffect(() => { if (mode === 'text') saveTextSeen(scope); }, [mode, scope]);
  // The dialog moves focus to its first control when it opens; the microtask runs after that.
  useEffect(() => { if (startWithText) queueMicrotask(() => box.current?.focus()); }, [startWithText]);
  useEffect(() => { if (result || filled) note.current?.focus(); }, [result, filled]);
  // On a small phone the message sits below the visible part of the fields.
  useEffect(() => { if (error) fields.current?.querySelector('[role="alert"]')?.scrollIntoView?.({ block: 'nearest' }); }, [error]);

  function choose(next: EntryMode) { setChosen(next); saveEntryMode(next, scope); }
  function write(value: string) {
    setTyped(value); setChosen('text'); setError(null); setResult(null); saveText(spaceId, value);
  }

  async function organize() {
    if (!ready) return;
    // The same sentence keeps its request id, so a retry is not counted twice.
    const current = attempt?.text === text ? attempt : { text, requestId: crypto.randomUUID() };
    setAttempt(current); setTyped(text); setChosen('text'); saveEntryMode('text', scope); setBusy(true); setError(null); setResult(null);
    try {
      const answer = await request(spaceId, { request_id: current.requestId, text, locale });
      onUsed(answer.usage.used);
      if (!mounted.current) return;
      const outcome = receive(answer);
      if (outcome.kind === 'error') setError(outcome.message);
      else if (outcome.kind === 'result') setResult({ value: outcome.result });
      else {
        formHandle.current?.fill(outcome.values);
        saveText(spaceId, ''); setFilled({ value: outcome.filled }); setChosen('form');
      }
    } catch (caught) {
      const key = aiErrorKey(caught instanceof AppClientError ? caught.code : '');
      if (key === 'limit') onUsed(aiLimit);
      setError(key === 'archived' ? archivedMessage : p(`ai.errors.${key}`));
    } finally { setBusy(false); }
  }

  const offlineHint = !online && mode === 'form';
  const action = result && renderAction?.(result.value, { text, setError });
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
    {mode === 'text' && <form className={`${formClassName} expense-form`} aria-label={t('textLabel')} data-dirty={text.trim() ? 'true' : undefined}
      onSubmit={event => { event.preventDefault(); void organize(); }}>
      <div className="expense-form__fields" ref={fields}>
        {recovery && <DraftRecovery load={recovery} reviewed={false} onDiscard={() => formHandle.current?.discardDraft()}
          onReview={() => { formHandle.current?.reviewDraft(); setChosen('form'); }} />}
        <TextEntryFields text={text} onText={write} busy={busy} remaining={remaining} seen={seen} online={online} error={error}
          workingNote={t('working')} inputRef={box} onSeen={() => { setAcknowledged(true); saveNoticeSeen(); box.current?.focus(); }} />
        {result && <div className="import-note" ref={note} tabIndex={-1}>{renderResult(result.value)}</div>}
      </div>
      <div className="import-actions">
        <PixelButton emphasis="secondary" type="button" onClick={onCancel}>{cancel}</PixelButton>
        {action || <PixelButton key="organize" emphasis="primary" type="submit" disabled={!ready}>{busy ? p('text.working') : t('submit')}</PixelButton>}
      </div>
    </form>}
    {renderForm({ ref: formHandle, hidden: mode === 'text', onRecovery: setRecovery,
      notice: filled && <div className="import-note" ref={note} tabIndex={-1}>{renderFilled(filled.value)}</div> })}
  </>;
}
