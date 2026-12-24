"use client";

import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useSyncExternalStore } from 'react';
import { resolveLocale } from '@/i18n/config';
import type { Analysis, AnalysisEntries } from '@/shared/api/analysis-contracts';
import { useFormatMoney } from '@/shared/i18n/format';
import { PixelButton } from '@/shared/ui/pixel-button';
import { PixelDialog } from '@/shared/ui/pixel-dialog';
import { EntryList } from './analysis-entries';
import { barShare, compare, comparedDays, dailyAverage, periodLabel, shortAmount, trendLabel, weekRange } from './analysis-format';
import { analysisHref, honoursCurrency, nextDay, type AnalysisParams } from './analysis-params';
import { readCurrency, rememberCurrency } from './currency-memory';

const periods = ['week', 'month', 'year'] as const;
const scopes = ['all', 'personal', 'shared'] as const;
const sum = (values: string[]) => values.reduce((total, value) => total + BigInt(value), BigInt(0)).toString();
const largest = (values: string[]) => values.reduce((max, value) => BigInt(value) > max ? BigInt(value) : max, BigInt(0));

/** Set when a listed expense is opened: Back shows the router's saved copy, which an edit there has made stale. */
let openedEntry = false;
const noSubscription = () => () => undefined;

export function AnalysisPage({ data, entries, params, userId = null }: { data: Analysis; entries: AnalysisEntries | null; params: AnalysisParams; userId?: string | null }) {
  const t = useTranslations('analysis');
  const common = useTranslations('common');
  const locale = resolveLocale(useLocale());
  const formatMoney = useFormatMoney();
  const router = useRouter();
  useEffect(() => {
    if (!openedEntry) return;
    openedEntry = false;
    router.refresh();
  }, [router]);
  const { period, scope, currency, range, summary } = data;
  const { current } = range;
  const money = (minor: string) => formatMoney(minor, currency);
  const remembered = useSyncExternalStore(noSubscription, () => readCurrency(userId), () => null);
  const prefer = params.prefer ?? remembered ?? undefined;
  const here: AnalysisParams = { period, anchor: range.start, scope, currency: params.currency, prefer };
  // Another period may have nothing in the picked currency, so there it is a preference.
  const elsewhere: AnalysisParams = { ...here, currency: undefined, prefer: params.currency ?? prefer };
  // The server cannot see the remembered currency: an address without one is completed here.
  const wanted = !params.currency && !params.prefer && remembered && remembered !== currency
    && honoursCurrency(data.currency_counts, remembered) ? remembered : null;
  const completed = wanted ? analysisHref({ ...params, prefer: wanted }) : null;
  useEffect(() => { if (completed) router.replace(completed, { scroll: false }); }, [completed, router]);
  const label = periodLabel(period, range, locale, (key, values) => t(key, values));
  const before = current ? t(`beforeSame.${period}`, { range: comparedDays(period, data.previous_range, locale) }) : t(`beforePast.${period}`);
  const total = compare(summary.total, summary.previous_total, currency, locale);
  const widest = largest(data.categories.map(line => sum([line.personal_minor, line.shared_minor])));
  const tallest = largest(data.trend.map(item => item.amount_minor));
  const trend = data.trend.map((item, index) => {
    const last = index === data.trend.length - 1;
    const name = trendLabel(period, item.start, locale);
    return { ...item, last, label: !last || !current ? name : period === 'week' ? t('thisWeek') : t('trendSoFar', { label: name }) };
  });
  const split = largest([summary.personal]) + largest([summary.shared]);
  return <div className="analysis-page">
    <h1>{t('title')}</h1>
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
        {data.currencies.length > 1 && <select className="pixel-field__input" aria-label={t('currency')} value={currency}
          onChange={event => {
            rememberCurrency(userId, event.target.value);
            router.push(analysisHref({ ...here, currency: event.target.value }), { scroll: false });
          }}>
          {data.currencies.map(item => <option key={item}>{item}</option>)}</select>}
      </div>
    </div>
    <section className="mimic-card analysis-card analysis-summary" aria-labelledby="analysis-spent">
      <h2 id="analysis-spent">{t(`spent.${current ? period : 'past'}`)}</h2>
      <strong className="analysis-total" data-testid="analysis-total">{money(summary.total)}</strong>
      <p className="analysis-compare" data-testid="analysis-compare">{total.direction === 'same' ? t('same', { before })
        : total.rate ? t(`${total.direction}Rate`, { before, amount: money(total.difference), rate: total.rate })
          : t(total.direction, { before, amount: money(total.difference) })}</p>
      <dl>
        <div><dt>{t('daily')}</dt><dd>{money(dailyAverage(summary.total, range.days_elapsed, currency))}</dd></div>
        <div><dt>{t('count')}</dt><dd>{t('countValue', { count: summary.count })}</dd></div>
      </dl>
      {scope === 'all' && <div className="analysis-split">
        <div className="analysis-split__bar" aria-hidden="true">
          <span className="analysis-bar--own" style={{ width: barShare(summary.personal, split) }} />
          <span className="analysis-bar--shared" style={{ width: barShare(summary.shared, split) }} />
        </div>
        <p><span><i className="analysis-bar--own" aria-hidden="true" />{t('sourceAmount', { source: t('scope.personal'), amount: money(summary.personal) })}</span>{' '}
          <span><i className="analysis-bar--shared" aria-hidden="true" />{t('sourceAmount', { source: t('scope.shared'), amount: money(summary.shared) })}</span></p>
      </div>}
    </section>
    <section className="mimic-card analysis-card" aria-labelledby="analysis-categories">
      <div className="analysis-heading"><h2 id="analysis-categories">{t('categories')}</h2>{data.categories.length > 0 && <span>{t(current ? 'comparedToSame' : 'comparedTo')}</span>}</div>
      {!data.categories.length ? <p>{t('empty')}</p> : <ul className="analysis-categories">{data.categories.map(line => {
        const amount = sum([line.personal_minor, line.shared_minor]);
        const change = compare(amount, line.previous_minor, currency, locale);
        return <li key={line.category_id}><Link href={analysisHref({ ...here, category: line.category_id })} prefetch={false} scroll={false}>
          <span className="analysis-line"><span>{line.name}</span>{' '}
            <span className="analysis-line__amount"><small>{t(`delta.${change.direction}`, { amount: money(change.difference) })}</small>{' '}
              <strong>{money(amount)}</strong><span aria-hidden="true">{'›'}</span></span></span>
          <span className="analysis-bar" aria-hidden="true">
            <span className="analysis-bar--own" style={{ width: barShare(line.personal_minor, widest) }} />
            <span className="analysis-bar--shared" style={{ width: barShare(line.shared_minor, widest) }} />
          </span>
        </Link></li>;
      })}</ul>}
    </section>
    <section className="mimic-card analysis-card" aria-labelledby="analysis-trend">
      <h2 id="analysis-trend">{t(`trend.${period}`)}</h2>
      <p className="analysis-hidden">{t('trendSummary', { title: t(`trend.${period}`), items: trend.map(item =>
        t('trendItem', { label: item.label, amount: money(item.amount_minor) })).join(common('listSeparator')) })}</p>
      <ol className="analysis-trend" aria-hidden="true">{trend.map(item => <li key={item.start} data-last={item.last || undefined}>
        <div>{BigInt(item.amount_minor) > BigInt(0) && <span className={item.last ? 'analysis-bar--own' : 'analysis-bar--shared'} style={{ height: barShare(item.amount_minor, tallest) }} />}</div>
        <b>{item.label}</b><span>{shortAmount(item.amount_minor, currency, locale)}</span></li>)}</ol>
    </section>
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
    <PixelDialog open={entries !== null} className="analysis-dialog" closeLabel={common('close')} onClose={() => router.replace(analysisHref(here), { scroll: false })}
      title={entries ? t('entries.title', { category: entries.category.name, period: label }) : ''}>
      {entries && <EntryList data={entries} onOpen={() => { openedEntry = true; }} />}
    </PixelDialog>
  </div>;
}
