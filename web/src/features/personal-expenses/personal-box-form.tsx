"use client";
import { useTranslations } from "next-intl";
import { MONEY_CURRENCIES } from '@/shared/finance/money-currencies';
import { LedgerIcon } from '@/shared/ui/pixel-notebook';
import { useState, type FormEvent } from 'react';
import { appFetch } from '@/shared/api/app-fetch';
import { financialSpaceSchema, type FinancialSpace } from '@/shared/api/financial-space-contracts';
import { PixelButton } from '@/shared/ui/pixel-button';
import { PixelField } from '@/shared/ui/pixel-field';
import { useOnline } from './use-online';
export function PersonalBoxForm({ onCreated }: { onCreated: (space: FinancialSpace) => void }) {
  const t = useTranslations('personal.box');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('TWD');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const online = useOnline();
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!online || busy) return;
    setBusy(true); setError('');
    try {
      const result = await appFetch<{ data: unknown }>('/api/app/me/spaces', { method: 'POST', body: JSON.stringify({
        name: name.trim(), mode: 'PERSONAL_EXPENSES', currency,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }) });
      onCreated(financialSpaceSchema.parse(result.data));
    } catch { setError(t('createUnconfirmed')); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="personal-form">
    <p>{t('privacy')}</p>
    <PixelField label={t('name')} required maxLength={100} value={name} onChange={e => setName(e.target.value)} disabled={busy} />
    <label className="pixel-field">{t('currency')}<select value={currency} onChange={e => setCurrency(e.target.value)} disabled={busy} className="pixel-field__input">
      {MONEY_CURRENCIES.map(code => <option key={code}>{code}</option>)}
    </select></label>
    {error && <p role="alert">{error}</p>}
    {!online && <p className="ledger-with-icon" role="status"><LedgerIcon name="status-offline" size={32} />{t('offline')}</p>}
    <PixelButton emphasis="primary" disabled={busy || !online}>{busy ? t('creating') : t('create')}</PixelButton>
  </form>;
}
