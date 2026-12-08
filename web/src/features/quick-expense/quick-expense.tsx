"use client";
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { HomeCard } from '@/shared/api/home-contracts';
import { PixelButton } from '@/shared/ui/pixel-button';
import { PixelDialog } from '@/shared/ui/pixel-dialog';
import { useOnline } from '../personal-expenses/use-online';
import { orderQuickExpenseSections, parseRecent, pushRecent, type QuickExpenseSection } from './quick-expense-sections';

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

/**
 * "Record an expense" from Home. Lists every chest the user can record in, grouped by "My chests"
 * and each group (`sections`); without `sections` only the given cards (one unnamed group) are used.
 */
export function QuickExpense({ cards, sections, initiallyOpen = false }: {
  cards: HomeCard[]; sections?: QuickExpenseSection[]; initiallyOpen?: boolean;
}) {
  const t = useTranslations();
  const all = useMemo(() => sections ?? [{ groupId: null, name: null, cards }], [sections, cards]);
  const eligibleSections = useMemo(() => all
    .map((section) => ({ key: section.groupId ?? 'personal', name: section.name, cards: section.cards.filter(isEligible) }))
    .filter((section) => section.cards.length > 0), [all]);
  const eligible = eligibleSections.flatMap((section) => section.cards);
  const [open, setOpen] = useState(initiallyOpen && eligible.length > 1);
  const recentRaw = useSyncExternalStore(() => () => undefined, readRecentRaw, () => '');
  const online = useOnline();
  const ordered = orderQuickExpenseSections(eligibleSections, readRecent(recentRaw));
  if (!eligible.length) {
    const hasGroupChests = all.some((section) => section.cards.some((card) => card.mode !== 'PERSONAL_EXPENSES'));
    return <Link className="quick-expense quick-expense--empty" href={hasGroupChests ? '/app/groups' : '/app/personal'}>{t('home.quick.createFirst')}</Link>;
  }
  if (eligible.length === 1) return online
    ? <Link className="quick-expense" href={destination(eligible[0])}
      onClick={() => rememberRecent(eligible[0].id)}>{t('common.recordExpense')}</Link>
    : <span aria-disabled="true" className="quick-expense">{t('common.recordExpense')}</span>;
  return <>
    <PixelButton type="button" disabled={!online} onClick={() => setOpen(true)}>{t('common.recordExpense')}</PixelButton>
    <PixelDialog open={open} title={t('home.quick.pickChest')} closeLabel={t('home.quick.close')} onClose={() => setOpen(false)}>
      <p>{t('home.quick.description')}</p>
      <div className="quick-expense-sections">{ordered.map((section) => <section key={section.key} aria-labelledby={`quick-expense-${section.key}`}>
        <h3 className="quick-expense-group" id={`quick-expense-${section.key}`}>{section.name ?? t('nav.chests')}</h3>
        <ul className="quick-expense-list">{section.cards.map((card) => <li key={card.id}><Link href={destination(card)}
          onClick={() => rememberRecent(card.id)}><strong>{card.name}</strong><span>{t.rich('common.modeCurrency', {
            mode: () => <>{t(`common.mode.${card.mode}`)}</>,
            currency: () => <>{card.currency}</>,
          })}</span></Link></li>)}</ul>
      </section>)}</div>
    </PixelDialog>
  </>;
}
