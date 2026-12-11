"use client";
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { HomeCard } from '@/shared/api/home-contracts';
import { PixelButton } from '@/shared/ui/pixel-button';
import { PixelDialog } from '@/shared/ui/pixel-dialog';
import { PixelNotice } from '@/shared/ui/pixel-notice';
import { useOnline } from '../personal-expenses/use-online';
import { loadContextCards } from './load-context-cards';
import { orderQuickExpenseSections, parseRecent, pushRecent, type QuickExpenseContext, type QuickExpenseSection } from './quick-expense-sections';

type EligibleCard = Extract<HomeCard, { access: 'PARTICIPANT' }>;

// Most recently used chests, newest first. The earlier build kept one id under `legacyRecentKey`.
const recentKey = 'mimic_recent_expense_spaces';
const legacyRecentKey = 'mimic_recent_expense_space';
function readRecentRaw() {
  try { return `${window.localStorage.getItem(recentKey) ?? ''}\n${window.localStorage.getItem(legacyRecentKey) ?? ''}`; }
  catch { return ''; }
}
function readRecent(raw: string) {
  const [list = '', legacy = ''] = raw.split('\n');
  return parseRecent(list, legacy);
}
function rememberRecent(id: string) {
  try {
    window.localStorage.setItem(recentKey, JSON.stringify(pushRecent(readRecent(readRecentRaw()), id)));
    window.localStorage.setItem(legacyRecentKey, id);
  } catch { /* A storage policy cannot prevent navigation. */ }
}
function destination(card: EligibleCard) {
  return card.mode === 'PERSONAL_EXPENSES' ? `/app/personal?space=${card.id}&quick=1` : `/app/spaces/${card.id}?quick=1`;
}
const isEligible = (card: HomeCard): card is EligibleCard => card.access === 'PARTICIPANT' && card.status === 'ACTIVE';

const contextKey = (groupId: string | null) => groupId ?? 'personal';
type LoadState = 'idle' | 'loading' | 'failed' | 'done';

/**
 * "Record an expense" from Home. Lists every chest the user can record in, grouped by "My chests"
 * and each group. Home reads only the current context (`cards`); the other `contexts` are read in
 * the browser the first time the picker opens and kept for as long as this Home view is mounted.
 * The current context's chests show at once, the others follow (loading state, retryable error).
 * `sections` gives every section up front instead (nothing is read); without either, only `cards`.
 */
export function QuickExpense({ cards, sections, contexts, current = null, initiallyOpen = false, load = loadContextCards }: {
  cards: HomeCard[]; sections?: QuickExpenseSection[]; contexts?: QuickExpenseContext[]; current?: string | null;
  initiallyOpen?: boolean; load?: (groupId: string | null) => Promise<HomeCard[]>;
}) {
  const t = useTranslations();
  const others = useMemo(() => (contexts ?? []).filter((context) => context.groupId !== current), [contexts, current]);
  const lazy = !sections && others.length > 0;
  const [loaded, setLoaded] = useState<Record<string, HomeCard[]>>({});
  const [loadState, setLoadState] = useState<LoadState>('idle');
  const all = useMemo<QuickExpenseSection[]>(() => {
    if (sections) return sections;
    if (!contexts) return [{ groupId: null, name: null, cards }];
    return contexts.flatMap((context) => {
      if (context.groupId === current) return [{ ...context, cards }];
      const found = loaded[contextKey(context.groupId)];
      return found ? [{ ...context, cards: found }] : [];
    });
  }, [sections, contexts, current, cards, loaded]);
  const eligibleSections = useMemo(() => all
    .map((section) => ({ key: contextKey(section.groupId), name: section.name, cards: section.cards.filter(isEligible) }))
    .filter((section) => section.cards.length > 0), [all]);
  const eligible = eligibleSections.flatMap((section) => section.cards);
  const [open, setOpen] = useState(initiallyOpen && (lazy || eligible.length > 1));
  const recentRaw = useSyncExternalStore(() => () => undefined, readRecentRaw, () => '');
  const online = useOnline();
  const ordered = orderQuickExpenseSections(eligibleSections, readRecent(recentRaw));
  const loading = useRef(false);

  const loadOthers = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    setLoadState('loading');
    const missing = others.filter((context) => !(contextKey(context.groupId) in loaded));
    const results = await Promise.allSettled(missing.map((context) => load(context.groupId)));
    const next: Record<string, HomeCard[]> = {};
    results.forEach((result, index) => { if (result.status === 'fulfilled') next[contextKey(missing[index].groupId)] = result.value; });
    setLoaded((previous) => ({ ...previous, ...next }));
    setLoadState(results.some((result) => result.status === 'rejected') ? 'failed' : 'done');
    loading.current = false;
  }, [others, loaded, load]);

  useEffect(() => {
    if (open && lazy && loadState === 'idle') void loadOthers();
  }, [open, lazy, loadState, loadOthers]);

  if (!lazy && !eligible.length) {
    const hasGroupChests = all.some((section) => section.cards.some((card) => card.mode !== 'PERSONAL_EXPENSES'));
    return <Link className="quick-expense quick-expense--empty" href={hasGroupChests ? '/app/groups' : '/app/personal'}>{t('home.quick.createFirst')}</Link>;
  }
  if (!lazy && eligible.length === 1) return online
    ? <Link className="quick-expense" href={destination(eligible[0])}
      onClick={() => rememberRecent(eligible[0].id)}>{t('common.recordExpense')}</Link>
    : <span aria-disabled="true" className="quick-expense">{t('common.recordExpense')}</span>;
  const settled = !lazy || loadState === 'done';
  const hasGroupChests = all.some((section) => section.cards.some((card) => card.mode !== 'PERSONAL_EXPENSES'));
  return <>
    <PixelButton emphasis="primary" type="button" disabled={!online} onClick={() => setOpen(true)}>{t('common.recordExpense')}</PixelButton>
    <PixelDialog open={open} title={t('home.quick.pickChest')} closeLabel={t('home.quick.close')} onClose={() => setOpen(false)}>
      <p>{t('home.quick.description')}</p>
      {lazy ? <div className="quick-expense-status" role="status">
        {open && (loadState === 'loading' || loadState === 'idle') ? <p className="quick-expense-loading">{t('home.quick.loadingOthers')}</p> : null}
      </div> : null}
      {lazy && loadState === 'failed' ? <div className="quick-expense-failed">
        <PixelNotice variant="error">{t('home.quick.loadFailed')}</PixelNotice>
        <PixelButton emphasis="ghost" type="button" onClick={() => void loadOthers()}>{t('home.quick.retry')}</PixelButton>
      </div> : null}
      <div className="quick-expense-sections">{ordered.map((section) => <section key={section.key} aria-labelledby={`quick-expense-${section.key}`}>
        <h3 className="quick-expense-group" id={`quick-expense-${section.key}`}>{section.name ?? t('nav.chests')}</h3>
        <ul className="quick-expense-list">{section.cards.map((card) => <li key={card.id}><Link href={destination(card)}
          onClick={() => rememberRecent(card.id)}><strong>{card.name}</strong><span>{t.rich('common.modeCurrency', {
            mode: () => <>{t(`common.mode.${card.mode}`)}</>,
            currency: () => <>{card.currency}</>,
          })}</span></Link></li>)}</ul>
      </section>)}</div>
      {settled && !eligible.length ? <Link className="quick-expense quick-expense--empty" href={hasGroupChests ? '/app/groups' : '/app/personal'}>{t('home.quick.createFirst')}</Link> : null}
    </PixelDialog>
  </>;
}
