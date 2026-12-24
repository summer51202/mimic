"use client";
import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';
import { PixelButton } from '@/shared/ui/pixel-button';
import { TEXT_LIMIT } from './import-text';

/** First use (spec §3): the reader confirms once per device that the content goes to an outside AI service. */
export function AiNotice({ id, seen, onSeen }: { id: string; seen: boolean; onSeen: () => void }) {
  const t = useTranslations('personalImport.ai');
  if (seen) return <p className="import-muted import-small" id={id}>{t('notice')}</p>;
  return <div className="import-note import-ai-notice" id={id} role="note">
    <p>{t('notice')}</p>
    <PixelButton emphasis="secondary" type="button" onClick={onSeen}>{t('ack')}</PixelButton>
  </div>;
}

/** The sentence itself (import P2): box, count, uses left, notice and messages. Shared by the import page and the expense dialog (P2.1). */
export function TextEntryFields({ text, onText, busy, remaining, seen, onSeen, online, error, workingNote, inputRef }: {
  text: string; onText: (text: string) => void; busy: boolean; remaining: number; seen: boolean; onSeen: () => void; online: boolean;
  error: string | null; workingNote?: string; inputRef?: RefObject<HTMLTextAreaElement | null>;
}) {
  const t = useTranslations('personalImport');
  return <>
    <label className="pixel-field">{t('text.label')}
      <textarea ref={inputRef} className="pixel-field__input import-textarea" rows={5} maxLength={TEXT_LIMIT} value={text} readOnly={busy}
        placeholder={t('text.placeholder')} aria-describedby="import-text-count import-text-notice" onChange={event => onText(event.target.value)} /></label>
    <p className="import-muted import-small import-text-meta"><span id="import-text-count">{t('text.count', { count: text.length, limit: TEXT_LIMIT })}</span>
      <span>{t('ai.remaining', { count: remaining })}</span></p>
    <AiNotice id="import-text-notice" seen={seen} onSeen={onSeen} />
    {!online && <p role="status">{t('ai.offline')}</p>}
    {busy && <p className="import-note" role="status">{workingNote ?? t('text.workingNote')}</p>}
    {!busy && (error ?? (remaining <= 0 ? t('ai.errors.limit') : null)) && <p role="alert">{error ?? t('ai.errors.limit')}</p>}
  </>;
}

/** Whether a sentence can be sent now. */
export function textReady({ text, seen, remaining, online, busy }: { text: string; seen: boolean; remaining: number; online: boolean; busy: boolean }) {
  return text.trim() !== '' && seen && remaining > 0 && online && !busy;
}

/** Import P2 step 2: one sentence in, a review list out. A form with text in it keeps the PWA update notice off. */
export function ImportTextStep({ heading, text, onText, busy, remaining, seen, onSeen, online, error, onBack, onSubmit }: {
  heading: RefObject<HTMLHeadingElement | null>; text: string; onText: (text: string) => void; busy: boolean; remaining: number;
  seen: boolean; onSeen: () => void; online: boolean; error: string | null; onBack: () => void; onSubmit: () => void;
}) {
  const t = useTranslations('personalImport');
  const ready = textReady({ text, seen, remaining, online, busy });
  return <form className="mimic-card import-panel" aria-labelledby="import-step-title" data-dirty={text.trim() ? 'true' : undefined}
    onSubmit={event => { event.preventDefault(); if (ready) onSubmit(); }}>
    <h2 id="import-step-title" ref={heading} tabIndex={-1}>{t('text.title')}</h2>
    <TextEntryFields text={text} onText={onText} busy={busy} remaining={remaining} seen={seen} onSeen={onSeen} online={online} error={error} />
    <div className="import-actions">
      <PixelButton emphasis="secondary" type="button" disabled={busy} onClick={onBack}>{t('previous')}</PixelButton>
      <PixelButton emphasis="primary" type="submit" disabled={!ready}>{busy ? t('text.working') : t('text.submit')}</PixelButton>
    </div>
  </form>;
}
