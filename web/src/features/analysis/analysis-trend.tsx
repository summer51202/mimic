"use client";

import { useLocale, useTranslations } from 'next-intl';
import type { CSSProperties } from 'react';
import { resolveLocale } from '@/i18n/config';
import type { Analysis } from '@/shared/api/analysis-contracts';
import type { TrendPeriod } from './analysis-categories';
import { barShare, shortAmount } from './analysis-format';
import { entranceDelay } from './analysis-insights';
import { useAnalysisMoney } from './analysis-money';
import { stackParts, type Part } from './category-colors';
import { ChartTip, useChartTip } from './chart-tip';

/** The height of the chart in `analysis.css`. */
const chartHeight = 140;
const zero = BigInt(0);
const byAmount = (a: Part, b: Part) => a.amount > b.amount ? -1 : a.amount < b.amount ? 1 : 0;

/** A part needs 2px of colour and 2px of ink: a short bar shows only its largest parts. */
function fitting(parts: Part[], share: string): Part[] {
  const room = Math.max(1, Math.floor((parseFloat(share) / 100 * chartHeight - 2) / 4));
  if (parts.length <= room) return parts;
  const kept = new Set([...parts].sort(byAmount).slice(0, room));
  return parts.filter(part => kept.has(part));
}

export function TrendChart({ data, periods, nameOf }: { data: Analysis; periods: TrendPeriod[]; nameOf: (id: string | null) => string }) {
  const t = useTranslations('analysis');
  const common = useTranslations('common');
  const locale = resolveLocale(useLocale());
  const { chart, shown, on } = useChartTip<HTMLOListElement>();
  const money = useAnalysisMoney(data);
  const tallest = data.trend.reduce((max, item) => BigInt(item.amount_minor) > max ? BigInt(item.amount_minor) : max, zero);
  return <>
    <p className="analysis-hidden">{t('trendSummary', { title: t(`trend.${data.period}`), items: data.trend.map((item, index) =>
      t('trendItem', { label: periods[index].label, amount: money(item.amount_minor) })).join(common('listSeparator')) })}</p>
    <ol className="analysis-trend" ref={chart}>{data.trend.map((item, index) => {
      const parts = stackParts(item.categories.map(part => ({ ...part, amount: BigInt(part.amount_minor) })));
      const total = t('trendItem', { label: periods[index].label, amount: money(item.amount_minor) });
      const top = [...parts].sort(byAmount).slice(0, 3).map(part => t('trendItem', { label: nameOf(part.id), amount: money(part.amount.toString()) }));
      const left = item.unconverted_count ? [t('trendUnconverted', { count: item.unconverted_count })] : [];
      const share = barShare(item.amount_minor, tallest);
      return <li key={item.start} data-last={index === data.trend.length - 1 || undefined} data-running={periods[index].running || undefined}
        style={{ '--delay': `${entranceDelay(index, data.trend.length)}ms` } as CSSProperties}>
        <button type="button" aria-label={[total, ...top, ...left].join(common('listSeparator'))} {...on(index)}>
          <span className="analysis-column">{BigInt(item.amount_minor) > zero && <span className="analysis-stack" style={{ height: share }}>
            {fitting(parts, share).map(part => <span key={part.id ?? 'other'} style={{ flexGrow: Number(part.amount), background: part.color }} />)}</span>}</span>
          <b>{periods[index].label}</b><span>{shortAmount(item.amount_minor, data.currency, locale)}</span>
        </button>
        {shown === index && <ChartTip column={index} columns={data.trend.length}><b>{total}</b>{[...top, ...left].map(text => <span key={text}>{text}</span>)}</ChartTip>}
      </li>;
    })}</ol>
  </>;
}
