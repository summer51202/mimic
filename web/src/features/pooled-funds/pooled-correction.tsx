'use client';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import type { PooledCorrection } from '@/shared/api/pooled-finance-contracts';
import { intlLocale, type EnabledLocale } from '@/i18n/config';
import { majorToMinorString } from '@/shared/finance/major-to-minor';
import { useFormatMoney } from '@/shared/i18n/format';
import { PixelButton } from '@/shared/ui/pixel-button';
import { PixelField } from '@/shared/ui/pixel-field';
import { LedgerIcon } from '@/shared/ui/pixel-notebook';

export type PooledCorrectionKind = PooledCorrection['source_kind'];

/**
 * A pooled correction's amount_minor is a signed change to the ledger balance (pooled-values.ts adds every
 * correction to the book). Money coming in (contributions) moves with the record; money going out
 * (repayments, returns, fund-paid expenses) moves against it, so a lower outflow is a positive correction.
 */
const direction = (kind: PooledCorrectionKind) => (kind === 'CONTRIBUTION' ? BigInt(1) : BigInt(-1));

export type PooledCorrectionView = {
  kind: PooledCorrectionKind; sourceId: string; originalMinor: string; currentMinor: string;
  count: number; latest?: PooledCorrection;
};

export function pooledCorrectionView(corrections: PooledCorrection[], kind: PooledCorrectionKind, sourceId: string, originalMinor: string): PooledCorrectionView {
  const history = corrections.filter((item) => item.source_kind === kind && item.source_id === sourceId);
  const total = history.reduce((sum, item) => sum + BigInt(item.amount_minor), BigInt(0));
  const latest = history.reduce<PooledCorrection | undefined>((current, item) => !current || item.created_at > current.created_at
    || (item.created_at === current.created_at && item.id > current.id) ? item : current, undefined);
  return { kind, sourceId, originalMinor, currentMinor: (BigInt(originalMinor) + direction(kind) * total).toString(), count: history.length, latest };
}

/** The ledger-balance delta to send when the record should read `correctMinor` instead of its current amount. */
export function pooledCorrectionDelta(view: PooledCorrectionView, correctMinor: string) {
  const recordDifference = BigInt(correctMinor) - BigInt(view.currentMinor);
  return { recordDifference: recordDifference.toString(), amountMinor: (direction(view.kind) * recordDifference).toString() };
}

export function PooledCorrectionLabel({ view, currency }: { view: PooledCorrectionView; currency: string }) {
  const t = useTranslations('pooled.correction');
  const money = useFormatMoney();
  if (!view.latest) return null;
  const { reason } = view.latest;
  return <div className="shared-correction-label"><LedgerIcon name="event-correction" size={32} /><div>
    <p>{t.rich('correctedTo', { count: view.count, amount: () => <>{money(view.currentMinor, currency)}</> })}</p>
    <p>{t.rich('reason', { reason: () => <>{reason}</> })}</p>
  </div></div>;
}

// Word joiners keep a YYYY-MM-DD date on one line in the dialog; the button's accessible name keeps the plain date.
function keepDatesTogether(text: string) {
  return text.replace(/(\d{4})-(\d{2})-(\d{2})/g, '$1\u2060-\u2060$2\u2060-\u2060$3');
}

function parseCorrectAmount(value: string, currency: string) {
  const trimmed = value.trim();
  // majorToMinorString only accepts positive amounts; a record may be corrected to zero.
  if (/^0(?:\.0+)?$/.test(trimmed)) { majorToMinorString(`1${trimmed.slice(1)}`, currency); return '0'; }
  return majorToMinorString(trimmed, currency);
}

function signedMoney(minor: string, currency: string, locale: string, money: (value: string, currency: string) => string) {
  const value = BigInt(minor);
  if (value === BigInt(0)) return money('0', currency);
  const sign = new Intl.NumberFormat(locale, { signDisplay: 'always' }).formatToParts(value < BigInt(0) ? -1 : 1)
    .find((part) => part.type === 'minusSign' || part.type === 'plusSign')?.value ?? '';
  return `${sign}${money((value < BigInt(0) ? -value : value).toString(), currency)}`;
}

export function PooledCorrectionForm({ view, target, currency, openedOn, today, busy, error, onSubmit }: {
  view: PooledCorrectionView; target: string; currency: string; openedOn: string; today: string; busy: boolean; error: string;
  onSubmit: (payload: { source_kind: PooledCorrectionKind; source_id: string; amount_minor: string; occurred_on: string; reason: string }) => Promise<void>;
}) {
  const t = useTranslations('pooled.correction');
  const money = useFormatMoney();
  const locale = intlLocale(useLocale() as EnabledLocale);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [reason, setReason] = useState('');
  const [invalid, setInvalid] = useState(false);
  let correctMinor: string | undefined;
  try { correctMinor = amount.trim() ? parseCorrectAmount(amount, currency) : undefined; } catch { correctMinor = undefined; }
  const delta = correctMinor === undefined ? undefined : pooledCorrectionDelta(view, correctMinor);
  const unchanged = delta?.recordDifference === '0';
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || unchanged) return;
    const trimmed = reason.trim();
    if (!delta || date < openedOn || date > today || !trimmed) { setInvalid(true); return; }
    setInvalid(false);
    await onSubmit({ source_kind: view.kind, source_id: view.sourceId, amount_minor: delta.amountMinor, occurred_on: date, reason: trimmed });
  }
  return <form className="pooled-form pooled-correction-form" onSubmit={submit} noValidate>
    <div className="pooled-correction-fields">
    <div>
      <p>{t.rich('original', { target: () => <>{keepDatesTogether(target)}</>, amount: () => <>{money(view.originalMinor, currency)}</> })}</p>
      {view.count > 0 && <p>{t.rich('current', { amount: () => <>{money(view.currentMinor, currency)}</> })}</p>}
    </div>
    <PixelField label={t('correctAmount', { currency })} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required disabled={busy} />
    <PixelField label={t('date')} type="date" value={date} min={openedOn} max={today} onChange={(event) => setDate(event.target.value)} required disabled={busy} />
    <PixelField label={t('reasonLabel')} value={reason} onChange={(event) => setReason(event.target.value)} required maxLength={2000} disabled={busy} />
    {delta && <p aria-live="polite">{t.rich('difference', { amount: () => <>{signedMoney(delta.recordDifference, currency, locale, money)}</> })}</p>}
    {unchanged && <p role="status">{t('noChange')}</p>}
    <p>{t('immutable')}</p>
    </div>
    {(invalid || error) && <p role="alert">{invalid ? t('invalid') : error}</p>}
    <PixelButton emphasis="primary" disabled={busy || unchanged}>{t('submit')}</PixelButton>
  </form>;
}
