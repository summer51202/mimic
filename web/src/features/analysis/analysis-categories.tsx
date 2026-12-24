"use client";

import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState, type CSSProperties } from 'react';
import { resolveLocale } from '@/i18n/config';
import type { Analysis } from '@/shared/api/analysis-contracts';
import { useFormatMoney } from '@/shared/i18n/format';
import { barShare, compare, dailyAverage } from './analysis-format';
import { entranceDelay } from './analysis-insights';
import { categoryColor } from './category-colors';

type Line = Analysis['categories'][number];
/** The label of each trend period, and whether that period is still running. */
export interface TrendPeriod { start: string; label: string; running: boolean }

const zero = BigInt(0);
const amountOf = (line: Line) => (BigInt(line.personal_minor) + BigInt(line.shared_minor)).toString();
const largest = (values: string[]) => values.reduce((max, value) => BigInt(value) > max ? BigInt(value) : max, zero);
const arrows = { more: '▲', less: '▼', same: null };

export function CategoryList({ data, periods, detailsHref }: { data: Analysis; periods: TrendPeriod[]; detailsHref: (categoryId: string) => string }) {
  const t = useTranslations('analysis');
  const locale = resolveLocale(useLocale());
  const formatMoney = useFormatMoney();
  const id = useId();
  const [open, setOpen] = useState<string | null>(null);
  const money = (minor: string) => formatMoney(minor, data.currency);
  const widest = largest(data.categories.flatMap(line => [amountOf(line), line.previous_minor]));
  return <ul className="analysis-categories">{data.categories.map((line, index) => {
    const amount = amountOf(line);
    const change = compare(amount, line.previous_minor, data.currency, locale);
    const expanded = open === line.category_id;
    const color = categoryColor(line.system_key);
    return <li key={line.category_id} style={{ '--category': color, '--delay': `${entranceDelay(index, data.categories.length)}ms` } as CSSProperties}>
      <button type="button" className="analysis-category" aria-expanded={expanded} aria-controls={`${id}-${line.category_id}`}
        onClick={() => setOpen(expanded ? null : line.category_id)}>
        <span className="analysis-line"><span className="analysis-name"><i className="analysis-swatch" aria-hidden="true" />{line.name}</span>{' '}
          <span className="analysis-line__amount"><small>{arrows[change.direction] && <span aria-hidden="true">{arrows[change.direction]}{' '}</span>}{t(`delta.${change.direction}`, { amount: money(change.difference) })}</small>{' '}
            <strong>{money(amount)}</strong><span className="analysis-mark" aria-hidden="true">{'›'}</span></span></span>
        <span className="analysis-bar" aria-hidden="true">
          {BigInt(amount) > zero && <span className="analysis-bar__fill" style={{ width: `calc(${barShare(amount, widest)} + 2px)` }} />}
          {BigInt(line.previous_minor) > zero && <span className="analysis-bar__previous" style={{ left: barShare(line.previous_minor, widest) }} />}
        </span>
      </button>
      <div id={`${id}-${line.category_id}`} hidden={!expanded} className="analysis-expanded">
        {expanded && <CategoryHistory data={data} line={line} periods={periods} href={detailsHref(line.category_id)} />}
      </div>
    </li>;
  })}</ul>;
}

function CategoryHistory({ data, line, periods, href }: { data: Analysis; line: Line; periods: TrendPeriod[]; href: string }) {
  const t = useTranslations('analysis');
  const common = useTranslations('common');
  const formatMoney = useFormatMoney();
  const amounts = data.trend.map(item => item.categories.find(part => part.category_id === line.category_id)?.amount_minor ?? '0');
  const tallest = largest(amounts);
  const total = amounts.reduce((all, amount) => all + BigInt(amount), zero).toString();
  const title = t(`trend.${data.period}`);
  return <>
    <p>{t('expand.average', { title, amount: formatMoney(dailyAverage(total, amounts.length, data.currency), data.currency) })}</p>
    <p className="analysis-hidden">{t('trendSummary', { title: line.name, items: periods.map((item, index) =>
      t('trendItem', { label: item.label, amount: formatMoney(amounts[index], data.currency) })).join(common('listSeparator')) })}</p>
    <ol className="analysis-history" aria-hidden="true">{periods.map((item, index) => <li key={item.start} data-running={item.running || undefined}>
      <div>{BigInt(amounts[index]) > zero && <span style={{ height: barShare(amounts[index], tallest) }} />}</div>
      <b>{item.label}</b></li>)}</ol>
    <Link className="mimic-text-button" href={href} prefetch={false} scroll={false}>{t('expand.details')}</Link>
  </>;
}
