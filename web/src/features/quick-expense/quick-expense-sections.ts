import type { HomeCard } from '@/shared/api/home-contracts';

/** One group of chests in the quick expense picker: "My chests" (`groupId` null) or one group. */
export interface QuickExpenseSection {
  groupId: string | null;
  /** The group's name; `null` for the personal section (labelled "My chests"). */
  name: string | null;
  cards: HomeCard[];
}

/** A Home context the picker can list: personal (`groupId` null) or one group. */
export interface QuickExpenseContext { groupId: string | null; name: string | null }

interface QuickExpenseGroup { id: string; name: string; status?: string | null }

const isActiveGroup = (group: QuickExpenseGroup) =>
  group.status === undefined || group.status === null || group.status === 'active';

/**
 * Every Home context the quick expense picker can list: personal first, then each active group in
 * `/groups` order. Home itself reads only the current context; the picker reads the others through
 * the same `/home` projection when it opens, so eligibility (participant, active) stays the API's.
 */
export function quickExpenseContexts(groups: QuickExpenseGroup[]): QuickExpenseContext[] {
  return [
    { groupId: null, name: null },
    ...groups.filter(isActiveGroup).map((group) => ({ groupId: group.id, name: group.name })),
  ];
}

const recentLimit = 20;

/** Most recently used first; `legacy` is the single id the earlier build stored. */
export function parseRecent(raw: string, legacy = ''): string[] {
  let ids: unknown = [];
  try { ids = JSON.parse(raw || '[]'); } catch { ids = []; }
  const list = Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
  return [...new Set([...list, ...(legacy ? [legacy] : [])])].slice(0, recentLimit);
}

export function pushRecent(recent: readonly string[], id: string): string[] {
  return [id, ...recent.filter((item) => item !== id)].slice(0, recentLimit);
}

/**
 * Orders sections and the chests inside them by recent use. Within a section, chests used more
 * recently come first and the rest keep the server order. Sections are ordered by their most
 * recently used chest; sections never used keep their place after them (personal, then groups).
 */
export function orderQuickExpenseSections<S extends { cards: { id: string }[] }>(sections: S[], recent: readonly string[]): S[] {
  const rank = (id: string) => { const index = recent.indexOf(id); return index === -1 ? Number.POSITIVE_INFINITY : index; };
  const byRank = <V>(items: V[], key: (item: V) => number) => items
    .map((item, index) => ({ item, index, rank: key(item) }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map(({ item }) => item);
  const sorted = sections.map((section) => ({ ...section, cards: byRank(section.cards, (card) => rank(card.id)) }));
  return byRank(sorted, (section) => Math.min(Number.POSITIVE_INFINITY, ...section.cards.map((card) => rank(card.id))));
}
