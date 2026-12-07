import type { HomeCard } from '@/shared/api/home-contracts';
import { parseMinorUnit } from '@/shared/finance/minor-unit';

export type ParticipantCard = Extract<HomeCard, { access: 'PARTICIPANT' }>;
export type GovernanceCard = Extract<HomeCard, { access: 'GOVERNANCE' }>;

/**
 * V3: a chest needs the reader's attention when they currently owe money in it, a fund is short,
 * the next contribution is overdue, or a settlement they take part in is in progress.
 */
export function needsAttention(card: ParticipantCard): boolean {
  if (card.mode === 'SHARED_EXPENSES') return parseMinorUnit(card.current_user_position_minor) < BigInt(0) || card.pending_batch !== null;
  if (card.mode === 'POOLED_FUND') return card.shortfall_minor !== '0' || card.next_occurrence?.timing === 'OVERDUE';
  return false;
}

/**
 * The most recent activity key, comparable as a string: the latest recorded instant (UTC), else the
 * latest occurred-on day (a day sorts before any instant of that day). Empty when there is no activity.
 */
export function lastActivityKey(card: ParticipantCard): string {
  if (card.latest_recorded) return new Date(card.latest_recorded.recorded_at).toISOString();
  return card.recent_activity.reduce((key, activity) => activity.occurred_on > key ? activity.occurred_on : key, '');
}

/**
 * V3 order: chests needing attention first, then the rest; each group by most recent activity, newest
 * first. Ties (and chests without activity) keep the server's order, so the order is stable.
 */
export function orderHomeCards(cards: HomeCard[]): { participants: ParticipantCard[]; governance: GovernanceCard[] } {
  const participants: { card: ParticipantCard; index: number; attention: boolean; key: string }[] = [];
  const governance: GovernanceCard[] = [];
  cards.forEach((card, index) => {
    if (card.access === 'GOVERNANCE') governance.push(card);
    else participants.push({ card, index, attention: needsAttention(card), key: lastActivityKey(card) });
  });
  participants.sort((a, b) => Number(b.attention) - Number(a.attention)
    || (a.key === b.key ? 0 : a.key > b.key ? -1 : 1)
    || a.index - b.index);
  return { participants: participants.map((item) => item.card), governance };
}
