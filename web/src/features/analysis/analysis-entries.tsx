"use client";

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import type { AnalysisEntries } from '@/shared/api/analysis-contracts';
import { useFormatMoney } from '@/shared/i18n/format';
import { useFormatDay } from '@/shared/i18n/use-browser-clock';
import { wholeUnits } from './analysis-format';

type Entry = AnalysisEntries['entries'][number];

/** A personal record opens in its edit dialog; a shared one (a correction too) at the expense's row in its chest. */
export function entryHref(entry: Entry): string {
  return entry.kind === 'PERSONAL'
    ? `/app/personal?space=${entry.space_id}&month=${entry.occurred_on.slice(0, 7)}&expense=${entry.expense_id}`
    : `/app/spaces/${entry.space_id}?task=SHARED_EXPENSE:${entry.expense_id}`;
}

export function EntryList({ data, onOpen }: { data: AnalysisEntries; onOpen: () => void }) {
  const t = useTranslations('analysis.entries');
  const formatMoney = useFormatMoney();
  const formatDay = useFormatDay();
  if (!data.entries.length) return <p>{t('empty')}</p>;
  return <>
    <ul className="analysis-entries">{data.entries.map(entry => { const money = (minor: string) => formatMoney(minor, entry.currency ?? data.currency); return <li key={entry.correction_id ?? entry.expense_id}>
      <Link href={entryHref(entry)} prefetch={false} onClick={onOpen}>
        <span><time dateTime={entry.occurred_on}>{formatDay(entry.occurred_on)}</time>
          {entry.kind === 'SHARED' && <>{' '}<span className="analysis-badge">{t(entry.correction_id ? 'correction' : 'shared')}</span></>}</span>
        <span className="analysis-line"><b>{entry.title}</b>{' '}<span className="analysis-line__amount"><strong>{money(entry.amount_minor)}</strong>{entry.converted_minor && <>{' '}<small>{'≈ '}{formatMoney(wholeUnits(entry.converted_minor, data.currency), data.currency)}</small></>}</span></span>
        {entry.total_minor !== null && <small>{t(entry.correction_id ? 'correctionShare' : 'share', { amount: money(entry.amount_minor), total: money(entry.total_minor) })}</small>}
      </Link></li>; })}</ul>
    {data.truncated && <p>{t('limit', { count: data.entries.length })}</p>}
  </>;
}
