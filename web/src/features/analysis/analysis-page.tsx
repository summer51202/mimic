"use client";

import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, type CSSProperties } from 'react';
import { resolveLocale } from '@/i18n/config';
import type { Analysis, AnalysisEntries } from '@/shared/api/analysis-contracts';
import { RECORDS_CHANGED } from '@/shared/api/app-fetch';
import { useRefresh } from '@/shared/api/use-refresh';
import { useBuddyLines } from '@/shared/buddy/buddy-lines';
import { analysisLines } from '@/shared/buddy/page-lines';
import { useFormatMoney } from '@/shared/i18n/format';
import { PixelButton } from '@/shared/ui/pixel-button';
import { PixelDialog } from '@/shared/ui/pixel-dialog';
import { SpendingCalendar } from './analysis-calendar';
import { CategoryList, type TrendPeriod } from './analysis-categories';
import { EntryList } from './analysis-entries';
import { ratesUnavailable, useAnalysisMoney } from './analysis-money';
import { compare, comparedDays, dailyAverage, periodLabel, trendLabel, weekRange, wholeUnits } from './analysis-format';
import { summarizePeriod, type Change } from './analysis-insights';
import { analysisHref, CONVERTED, nextDay, type AnalysisParams } from './analysis-params';
import { TrendChart } from './analysis-trend';
import { stackParts } from './category-colors';
import { moveOldCurrency, rememberCurrency } from './currency-memory';

const periods = ['week', 'month', 'year'] as const;
const scopes = ['all', 'personal', 'shared'] as const;
const sum = (values: string[]) => values.reduce((total, value) => total + BigInt(value), BigInt(0)).toString();

/** Set when a listed expense is opened: Back shows the router's saved copy, which an edit there has made stale. */
let openedEntry = false;
/** While rates are still coming in the page looks again by itself, this often at most. */
const LOOK_AGAIN_MS = 3000;
const LOOKS = 3;

export function AnalysisPage({ data, entries, params, userId = null, names = {}, mainCurrency = null, remembered = null }: {
  data: Analysis; entries: AnalysisEntries | null; params: AnalysisParams; userId?: string | null; names?: Readonly<Record<string, string>>; mainCurrency?: string | null; remembered?: string | null;
}) {
  const t = useTranslations('analysis');
  const common = useTranslations('common');
  const say = useTranslations('buddy.say');
  const locale = resolveLocale(useLocale());
  const formatMoney = useFormatMoney();
  const router = useRouter();
  const refresh = useRefresh();
  useEffect(() => {
    // A change may still be on its way when the reader is already back here.
    window.addEventListener(RECORDS_CHANGED, refresh);
    if (openedEntry) { openedEntry = false; refresh(); }
    return () => window.removeEventListener(RECORDS_CHANGED, refresh);
  }, [refresh]);
  const { period, scope, currency, range, summary, conversion } = data;
  /** What the menu shows as chosen. */
  const choice = conversion ? CONVERTED : currency;
  const { current } = range;
  const money = useAnalysisMoney(data);
  const prefer = params.prefer ?? remembered ?? undefined;
  const here: AnalysisParams = { period, anchor: range.start, scope, currency: params.currency, prefer };
  // Another period may have nothing in the picked currency, so there it is a preference.
  const elsewhere: AnalysisParams = { ...here, currency: undefined, prefer: params.currency ?? prefer };
  const chosen = !!(params.currency || params.prefer);
  useEffect(() => {
    const moved = moveOldCurrency(userId, remembered);
    if (moved && moved !== choice && !chosen) refresh();
  }, [userId, remembered, choice, chosen, refresh]);
  const pending = (conversion?.pending_dates ?? 0) > 0;
  const shown = [period, range.start, scope, choice].join();
  const looks = useRef({ shown, count: 0 });
  useEffect(() => {
    if (looks.current.shown !== shown) looks.current = { shown, count: 0 };
    if (!pending || looks.current.count >= LOOKS) return;
    const timer = setTimeout(() => { looks.current.count += 1; refresh(); }, LOOK_AGAIN_MS);
    return () => clearTimeout(timer);
    // Every answer is a new `data`.
  }, [data, pending, shown, refresh]);
  const label = periodLabel(period, range, locale, (key, values) => t(key, values));
  const before = current ? t(`beforeSame.${period}`, { range: comparedDays(period, data.previous_range, locale) }) : t(`beforePast.${period}`);
  const total = compare(summary.total, summary.previous_total, currency, locale);
  const periodsShown = data.trend.map((item, index): TrendPeriod => {
    const running = current && index === data.trend.length - 1;
    const name = trendLabel(period, item.start, locale);
    return { start: item.start, running, label: !running ? name : period === 'week' ? t('thisWeek') : t('trendSoFar', { label: name }) };
  });
  const parts = stackParts(data.categories.map(line => ({ ...line, amount: BigInt(line.personal_minor) + BigInt(line.shared_minor) })));
  const nameOf = (id: string | null) => (id && (data.categories.find(line => line.category_id === id)?.name ?? names[id])) || t('other');
  // Changes are told in whole units, as on the total; a smaller one is told exactly, unless amounts are approximate anyway.
  const whole = (minor: string) => { const { difference } = compare(minor, '0', currency, locale); return formatMoney(difference === '0' ? minor : difference, currency); };
  const unavailable = ratesUnavailable(data);
  const summed = unavailable ? null : summarizePeriod(data);
  useBuddyLines('analysis', unavailable ? [] : analysisLines(say, { top: summed?.top ?? null, data }));
  const told = (change: Change | null) => change && (!conversion || wholeUnits(change.amount, currency) !== '0') ? change : null;
  const insight = summed && { top: summed.top, up: told(summed.up), down: told(summed.down) };
  const stillComing = pending && <p className="analysis-basis" role="status" data-testid="analysis-pending">{t('ratesPending')}</p>;
  const changes = insight?.up && insight.down
    ? t('summary.upDown', { before, up: insight.up.name, upAmount: whole(insight.up.amount), down: insight.down.name, downAmount: whole(insight.down.amount) })
    : insight?.up ? t('summary.up', { before, up: insight.up.name, upAmount: whole(insight.up.amount) })
      : insight?.down ? t('summary.down', { before, down: insight.down.name, downAmount: whole(insight.down.amount) }) : null;
  return <div className="analysis-page">
    <h1>{t('title')}</h1>
    {insight && <p className="analysis-insight" data-testid="analysis-insight">{insight.top && t('summary.top', { category: insight.top })}{insight.top && changes && locale === 'en' && ' '}{changes}</p>}
    <div className="analysis-controls">
      <div className="analysis-choices" role="group" aria-label={t('period.label')}>{periods.map(item =>
        <Link className="pixel-choice" key={item} href={analysisHref({ ...elsewhere, period: item, anchor: current ? range.today : range.start })} prefetch={false} scroll={false}
          aria-current={item === period ? 'true' : undefined}>{t(`period.${item}`)}</Link>)}</div>
      <div className="analysis-range">
        <Link className="pixel-button" data-emphasis="secondary" data-focus-ring="visible" data-icon-only="true" aria-label={t('previous')} prefetch={false} scroll={false}
          href={analysisHref({ ...elsewhere, anchor: data.trend[data.trend.length - 2].start })}><span aria-hidden="true">{'‹'}</span></Link>
        <p role="status"><strong>{label.split(weekRange).map((day, index) => <Fragment key={day}>{index > 0 && weekRange}<b>{day}</b></Fragment>)}</strong>{' '}<span>{current ? t(`soFar.${period}`, { days: range.days_elapsed }) : t('wholePeriod', { days: range.days_elapsed })}</span></p>
        {current ? <PixelButton type="button" emphasis="secondary" disabled iconOnlyLabel={t('next')}><span aria-hidden="true">{'›'}</span></PixelButton>
          : <Link className="pixel-button" data-emphasis="secondary" data-focus-ring="visible" data-icon-only="true" aria-label={t('next')} prefetch={false} scroll={false}
            href={analysisHref({ ...elsewhere, anchor: nextDay(range.end) })}><span aria-hidden="true">{'›'}</span></Link>}
      </div>
      <div className="analysis-filters">
        <div className="analysis-choices" role="group" aria-label={t('scope.label')}>{scopes.map(item =>
          <Link className="pixel-choice" key={item} href={analysisHref({ ...here, scope: item })} prefetch={false} scroll={false}
            aria-current={item === scope ? 'true' : undefined}>{t(`scope.${item}`)}</Link>)}</div>
        {data.currencies.length > 1 && <select className="pixel-field__input" aria-label={t('currency')} value={choice}
          onChange={event => {
            rememberCurrency(userId, event.target.value);
            router.push(analysisHref({ ...here, currency: event.target.value }), { scroll: false });
          }}>
          {(conversion || mainCurrency) && <option value={CONVERTED}>{t('currencyConverted', { currency: conversion ? currency : mainCurrency! })}</option>}
          {data.currencies.map(item => <option key={item}>{item}</option>)}</select>}
      </div>
    </div>
    {/* A new key replays the entrance and folds the open category when the period, scope or currency changes. */}
    {unavailable ? <section className="mimic-card analysis-card">
      <p role="status">{t('ratesUnavailable')}</p>
      {stillComing}
      <Link className="pixel-button" data-emphasis="secondary" data-focus-ring="visible" href={analysisHref({ ...here, currency: [...data.currency_counts].sort((a, b) => b.count - a.count)[0].currency })} prefetch={false} scroll={false}>{t('backToOne')}</Link>
    </section> : <>
    <Fragment key={shown}>
    <section className="mimic-card analysis-card analysis-summary" aria-labelledby="analysis-spent">
      <h2 id="analysis-spent">{t(`spent.${current ? period : 'past'}`)}</h2>
      <strong className="analysis-total" data-testid="analysis-total">{money(summary.total)}</strong>
      {conversion && <p className="analysis-basis">{t('conversionNote')}</p>}
      {stillComing}
      {conversion && conversion.unconverted.count > 0 && <p className="analysis-basis" data-testid="analysis-unconverted">{t('unconverted', { count: conversion.unconverted.count })}{locale === 'en' ? ' (' : '\uFF08'}{
        conversion.unconverted.by_currency.map(item => formatMoney(item.amount, item.currency)).join(common('listSeparator'))}{locale === 'en' ? ')' : '\uFF09'}</p>}
      <p className="analysis-compare" data-testid="analysis-compare">{total.direction === 'same' ? t('same', { before })
        : total.rate ? t(`${total.direction}Rate`, { before, amount: money(total.difference), rate: total.rate })
          : t(total.direction, { before, amount: money(total.difference) })}</p>
      <dl>
        <div><dt>{t('daily')}</dt><dd>{money(dailyAverage(summary.total, range.days_elapsed, currency))}</dd></div>
        <div><dt>{t('count')}</dt><dd>{t('countValue', { count: summary.count })}</dd></div>
      </dl>
      {parts.length > 0 && <div className="analysis-composition">
        <div className="analysis-composition__bar" aria-hidden="true">{parts.map(part =>
          <span key={part.id ?? 'other'} style={{ flexGrow: Number(part.amount), background: part.color }} />)}</div>
        <ul className="analysis-legend">{parts.map(part => <li key={part.id ?? 'other'} style={{ '--category': part.color } as CSSProperties}>
          <i className="analysis-swatch" aria-hidden="true" />{nameOf(part.id)}</li>)}</ul>
      </div>}
      {scope === 'all' && <p className="analysis-split">
        <span><i className="analysis-source" aria-hidden="true" />{t('sourceAmount', { source: t('scope.personal'), amount: money(summary.personal) })}</span>{' '}
        <span><i className="analysis-source" data-shared="true" aria-hidden="true" />{t('sourceAmount', { source: t('scope.shared'), amount: money(summary.shared) })}</span></p>}
    </section>
    <section className="mimic-card analysis-card" aria-labelledby="analysis-categories">
      <div className="analysis-heading"><h2 id="analysis-categories">{t('categories')}</h2>{data.categories.length > 0 && <span>{t('previousMark', { before })}</span>}</div>
      {!data.categories.length ? <p>{t('empty')}</p>
        : <CategoryList data={data} periods={periodsShown} detailsHref={category => analysisHref({ ...here, category })} />}
    </section>
    {period !== 'year' && data.days.length > 0 && <section className="mimic-card analysis-card" aria-labelledby="analysis-days">
      <h2 id="analysis-days">{t(period === 'week' && current ? 'days.week' : 'days.month')}</h2>
      <SpendingCalendar data={data} />
    </section>}
    <section className="mimic-card analysis-card" aria-labelledby="analysis-trend">
      <h2 id="analysis-trend">{t(`trend.${period}`)}</h2>
      <TrendChart data={data} periods={periodsShown} nameOf={nameOf} />
    </section>
    </Fragment>
    {data.places.length > 0 && <section className="mimic-card analysis-card" aria-labelledby="analysis-places">
      <h2 id="analysis-places">{t('places')}</h2>
      <ul className="analysis-rows">{data.places.map(place => <li key={place.name}>
        <span>{place.has_shared ? t('sharedPlace', { name: place.name }) : place.name} <small>{t('times', { count: place.count })}</small></span>
        <strong>{money(place.amount_minor)}</strong></li>)}</ul>
    </section>}
    {data.pools.length > 0 && <section className="mimic-card__sub analysis-card analysis-card--pools" aria-labelledby="analysis-pools">
      <div className="analysis-heading"><h2 id="analysis-pools">{t('pools')}</h2><strong>{money(sum(data.pools.map(pool => pool.amount_minor)))}</strong></div>
      <p>{t('poolsNote')}</p>
      <ul className="analysis-rows">{data.pools.map(pool => <li key={pool.space_id}><span>{pool.name}</span><span>{money(pool.amount_minor)}</span></li>)}</ul>
    </section>}
    {data.deduped_count > 0 && <p className="analysis-note">{t('deduped', { count: data.deduped_count })}</p>}
    </>}
    <PixelDialog open={entries !== null} className="analysis-dialog" closeLabel={common('close')} onClose={() => router.replace(analysisHref(here), { scroll: false })}
      title={entries ? t('entries.title', { category: entries.category.name, period: label }) : ''}>
      {entries && <EntryList data={entries} onOpen={() => { openedEntry = true; }} />}
    </PixelDialog>
  </div>;
}
