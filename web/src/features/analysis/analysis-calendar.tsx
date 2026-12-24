"use client";

import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { intlLocale, resolveLocale } from '@/i18n/config';
import type { Analysis } from '@/shared/api/analysis-contracts';
import { useFormatMoney } from '@/shared/i18n/format';
import { dayLevels, entranceDelay, leadingBlanks } from './analysis-insights';
import { ChartTip, useChartTip } from './chart-tip';

const shades = [0, 1, 2, 3, 4];

/** Every day of the month or the week, darker where more was spent (spec 2026-12-24 §4.6). */
export function SpendingCalendar({ data }: { data: Analysis }) {
  const t = useTranslations('analysis.days');
  const locale = resolveLocale(useLocale());
  const formatMoney = useFormatMoney();
  const { chart, shown, on } = useChartTip<HTMLDivElement>();
  const cells = useRef<Array<HTMLButtonElement | null>>([]);
  const { days, range } = data;
  // Text dates in one format compare like dates.
  const elapsed = days.filter(day => day.date <= range.today);
  const levels = dayLevels(elapsed.map(day => day.amount_minor));
  // One stop for the Tab key; the arrow keys walk from there.
  const [stop, setStop] = useState(Math.max(0, elapsed.length - 1));
  const blanks = data.period === 'month' ? leadingBlanks(range.start, locale) : 0;
  const rows = Math.ceil((blanks + days.length) / 7);
  const dateText = new Intl.DateTimeFormat(intlLocale(locale), { timeZone: 'UTC', month: locale === 'en' ? 'short' : 'numeric', day: 'numeric', weekday: 'short' });
  const walk = (event: KeyboardEvent, index: number) => {
    const to = ({ ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - 7, ArrowDown: index + 7, Home: 0, End: days.length - 1 } as Record<string, number>)[event.key];
    if (to === undefined) return;
    event.preventDefault();
    cells.current[to]?.focus();
  };
  return <>
    <div className="analysis-days" ref={chart}>{days.map((day, index) => {
      const future = index >= elapsed.length;
      const date = dateText.format(new Date(`${day.date}T00:00:00Z`));
      const text = future ? t('future', { date }) : day.amount_minor === '0' ? t('none', { date }) : t('cell', { date, amount: formatMoney(day.amount_minor, data.currency) });
      const column = (blanks + index) % 7;
      const { onFocus, ...handlers } = on(index);
      return <div key={day.date} className="analysis-day" style={{ gridColumnStart: index === 0 ? blanks + 1 : undefined,
        '--delay': `${entranceDelay(Math.floor((blanks + index) / 7), rows)}ms` } as CSSProperties}>
        <button type="button" ref={cell => { cells.current[index] = cell; }} aria-label={text} aria-current={day.date === range.today ? 'date' : undefined}
          data-level={future ? undefined : levels[index]} data-future={future || undefined} tabIndex={index === stop ? 0 : -1}
          {...handlers} onFocus={() => { setStop(index); onFocus(); }} onKeyDown={event => walk(event, index)}>{Number(day.date.slice(8))}</button>
        {shown === index && <ChartTip column={column} columns={7}>{text}</ChartTip>}
      </div>;
    })}</div>
    <div className="analysis-days-legend">
      <span aria-hidden="true">{t('fewer')}{shades.map(level => <i key={level} data-level={level} />)}{t('more')}</span>
      <span>{t('active', { elapsed: elapsed.length, days: levels.filter(level => level > 0).length })}</span>
    </div>
  </>;
}
