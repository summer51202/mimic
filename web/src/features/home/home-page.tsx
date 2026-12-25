"use client";
import { nowrapDate } from '@/shared/i18n/nowrap-date';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { Group } from '@/shared/api/domain-contracts';
import type { HomeCard, HomeResponse } from '@/shared/api/home-contracts';
import { parseMinorUnit } from '@/shared/finance/minor-unit';
import { useFormatMoney } from '@/shared/i18n/format';
import { useBuddyLines } from '@/shared/buddy/buddy-lines';
import { homeLines } from '@/shared/buddy/page-lines';
import { homeActivityKey, isNewerHomeActivity } from '@/shared/scene/home-activity';
import { PixelPanel } from '@/shared/ui/pixel-panel';
import { useBrowserClock, useFormatDay } from '@/shared/i18n/use-browser-clock';
import { useOnline } from '../personal-expenses/use-online';
import { AvatarPicker } from '../avatar/avatar-picker';
import { deferCelebrationUntilNavigation, requestMilestoneCheck } from '../milestones/milestone-signal';
import type { HomeAvatar } from './home-queries';
import { HomeScene } from './home-scene';
import { quickExpenseContexts } from '../quick-expense/quick-expense-sections';
import { personalHomeContext, rememberHomeContext } from './home-context';
import { orderHomeCards } from './home-order';

function participantHref(card: Extract<HomeCard, { access: 'PARTICIPANT' }>) {
  return card.mode === 'PERSONAL_EXPENSES' ? `/app/personal?space=${card.id}` : `/app/spaces/${card.id}`;
}
function latestActivity(cards: HomeCard[]) {
  let latest: { card: Extract<HomeCard, { access: 'PARTICIPANT' }>;
    activity: Extract<HomeCard, { access: 'PARTICIPANT' }>['recent_activity'][number] } | undefined;
  for (const card of cards) {
    if (card.access !== 'PARTICIPANT') continue;
    for (const activity of card.recent_activity) {
      if (!latest || activity.occurred_on > latest.activity.occurred_on ||
        (activity.occurred_on === latest.activity.occurred_on && activity.id > latest.activity.id)) {
        latest = { card, activity };
      }
    }
  }
  return latest;
}

function latestRecordedKey(cards: HomeCard[]) {
  let latest: string | null = null;
  for (const card of cards) {
    if (card.access !== 'PARTICIPANT' || card.latest_recorded === null) continue;
    const { recorded_at, id } = card.latest_recorded;
    const key = homeActivityKey(recorded_at, id);
    if (latest === null || isNewerHomeActivity(key, latest)) latest = key;
  }
  return latest;
}

function CardSummary({ card }: { card: Extract<HomeCard, { access: 'PARTICIPANT' }> }) {
  const t = useTranslations();
  const formatMoney = useFormatMoney();
  const formatDay = useFormatDay();
  const money = (value: string) => formatMoney(value, card.currency);
  if (card.mode === 'PERSONAL_EXPENSES') return <><span>{t('home.monthSpending')}</span><strong>{money(card.spending_minor)}</strong>
    <small>{card.recent_categories.length ? t('home.categories', { names: card.recent_categories.map((item) => item.category_name).join(t('common.listSeparator')) }) : t('home.noMonthSpending')}</small></>;
  if (card.mode === 'SHARED_EXPENSES') {
    const value = parseMinorUnit(card.current_user_position_minor);
    return <><span>{t(value > BigInt(0) ? 'home.owed' : value < BigInt(0) ? 'home.owe' : 'home.settledUp')}</span><strong>{money((value < BigInt(0) ? -value : value).toString())}</strong>
      <small>{t.rich(card.pending_batch ? 'home.sharedSpendingPending' : 'home.sharedSpending', {
        amount: () => <>{money(card.spending_minor)}</>,
      })}</small></>;
  }
  const next = card.next_occurrence;
  return <><span>{t('home.availableBalance')}</span><strong>{money(card.available_balance_minor)}</strong>
    <small>{t.rich('home.fundDetails', {
      balance: () => <>{money(card.book_balance_minor)}</>,
      unpaid: () => <>{money(card.pending_reimbursement_minor)}</>,
    })}</small>
    {card.shortfall_minor !== '0' && <em>{t.rich('home.shortfall', { amount: () => <>{money(card.shortfall_minor)}</> })}</em>}
    {next && (next.timing === 'OVERDUE'
      // V10: due before today in the chest's timezone (the API's `timing`).
      ? <small className="space-card__overdue">{t.rich('home.overdueContribution', {
        nowrap: nowrapDate,
        date: () => <time dateTime={next.due_on}>{formatDay(next.due_on)}</time>,
        amount: () => <>{money(next.amount_minor)}</>,
      })}</small>
      : <small>{t.rich('home.nextContribution', {
        nowrap: nowrapDate,
        date: () => <time dateTime={next.due_on}>{formatDay(next.due_on)}</time>,
        amount: () => <>{money(next.amount_minor)}</>,
      })}</small>)}</>;
}

const noAvatar: HomeAvatar = { avatarClass: null, prompt: false };

export function HomePage({ avatar = noAvatar, data, groups, openQuick }: {
  avatar?: HomeAvatar; data: HomeResponse; groups: Group[]; openQuick: boolean;
}) {
  const t = useTranslations();
  const formatDay = useFormatDay();
  // Local choices win until the server sends a newer profile (a new `avatar` object).
  const [local, setLocal] = useState({ from: avatar, ...avatar });
  if (local.from !== avatar) setLocal({ from: avatar, ...avatar });
  const online = useOnline();
  // V7 (declared first, so the milestone check below already sees it): a celebration never competes
  // with the class picker; it waits for the next page change.
  useEffect(() => { if (local.prompt) deferCelebrationUntilNavigation(); }, [local.prompt]);
  // Phase milestones §5.1: every Home read may have cleared the quest board.
  useEffect(() => { requestMilestoneCheck(); }, [data.generated_at]);
  // V2: remember the context shown, so `/app` without `?group` returns to it.
  const contextKey = data.context.kind === 'PERSONAL' ? personalHomeContext : data.context.id;
  useEffect(() => { rememberHomeContext(contextKey); }, [contextKey]);
  const { participants, governance } = orderHomeCards(data.cards);
  // Quick expense reads the other contexts itself, when it opens (UX 5B): Home reads only this one.
  const quickContexts = useMemo(() => quickExpenseContexts(groups), [groups]);
  const latest = latestActivity(data.cards);
  const today = useBrowserClock()?.today;
  useBuddyLines('home', homeLines(useTranslations('buddy.say'), {
    data, today, money: useFormatMoney(), latest: latest ? { activity: latest.activity, currency: latest.card.currency } : null,
  }));
  const title = data.context.kind === 'PERSONAL' ? t('nav.chests') : data.context.name;
  const contexts = <nav aria-label={t('home.contextLabel')} className="space-home-contexts"><Link className="pixel-choice" aria-current={data.context.kind === 'PERSONAL' ? 'page' : undefined} href="/app"
    onClick={() => rememberHomeContext(personalHomeContext)}>{t('home.personalTab')}</Link>
    {groups.map((group) => <Link className="pixel-choice" aria-current={data.context.kind === 'GROUP' && data.context.id === group.id ? 'page' : undefined}
      href={`/app?group=${encodeURIComponent(group.id)}`} key={group.id} onClick={() => rememberHomeContext(group.id)}>{group.name}</Link>)}</nav>;
  return <div className="space-home">
    {local.prompt && <AvatarPicker
      initialClass={null} mode="first"
      onChosen={(avatarClass) => setLocal({ ...local, avatarClass, prompt: false })}
      onClose={() => setLocal({ ...local, prompt: false })}
      onDismissed={() => setLocal({ ...local, prompt: false })}
    />}
    {contexts}
    <HomeScene
      avatarClass={local.avatarClass}
      cards={data.cards} quickContexts={quickContexts} quickCurrent={data.context.kind === 'PERSONAL' ? null : data.context.id} openQuick={openQuick} online={online} taskCount={data.task_count}
      context={data.context.kind === 'PERSONAL' ? 'personal' : data.context.id}
      activityKey={latestRecordedKey(data.cards)}
      adventure={<PixelPanel className="home-adventure">
        <h1>{title}</h1>
        {latest ? <Link className="mimic-text-button" href={participantHref(latest.card)}>
          {t.rich('home.adventure', {
            nowrap: nowrapDate,
            title: () => <>{latest.activity.title}</>,
            chest: () => <>{latest.card.name}</>,
            date: () => <time dateTime={latest.activity.occurred_on}>{formatDay(latest.activity.occurred_on)}</time>,
          })}
        </Link> : <p>{t('home.noAdventures')}</p>}
        {data.task_count > 0 && <Link className="mimic-text-button" href="/app/tasks">{t.rich('home.openQuests', {
          count: data.task_count,
          countValue: (chunks) => <>{chunks}</>,
        })}</Link>}
        <Link className="mimic-text-button" href="/app/adventure-log">{t('adventureLog.link')}</Link>
      </PixelPanel>}
    />
    {!online && <p className="space-home-state" role="status">{t('home.offlineNotice')}</p>}
    {data.context.kind === 'GROUP' && <p className="space-home-description">{t('home.groupDescription')}</p>}
    {!data.cards.length ? <PixelPanel><h2>{t('home.noChests')}</h2><p>{t(data.context.kind === 'PERSONAL' ? 'home.noPersonalChest' : 'home.noPartyChest')}</p>
      <Link className="mimic-text-button" href={data.context.kind === 'PERSONAL' ? '/app/personal' : `/app/groups/${data.context.id}`}>{t('home.createChest')}</Link></PixelPanel>
      : <section aria-label={t('home.chestList')} className="space-home-grid">{participants.map((card) =>
        <Link className={`mimic-card space-card space-card--${card.mode.toLowerCase()}${card.mode === 'POOLED_FUND' && card.next_occurrence?.timing === 'OVERDUE' ? ' space-card--overdue' : ''}`}
          href={participantHref(card)} key={card.id}>
          <span>{t.rich('common.modeCurrency', {
            mode: () => <>{t(`common.mode.${card.mode}`)}</>,
            currency: () => <>{card.currency}</>,
          })}</span><h2>{card.name}</h2><CardSummary card={card} />
          {card.recent_activity[0] && <small>{t.rich('home.latest', {
            nowrap: nowrapDate,
            title: () => <>{card.recent_activity[0].title}</>,
            date: () => <time dateTime={card.recent_activity[0].occurred_on}>{formatDay(card.recent_activity[0].occurred_on)}</time>,
          })}</small>}</Link>)}
        {/* U15: chests the reader only governs collapse into one row that opens the party page. */}
        {governance.length > 0 && <Link className="mimic-text-button space-home-governance" data-governance-count={governance.length}
          href={data.context.kind === 'GROUP' ? `/app/groups/${data.context.id}` : '/app/groups'}>
          {t('home.governanceCollapsed', { count: governance.length })}</Link>}</section>}
  </div>;
}
