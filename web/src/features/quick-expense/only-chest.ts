import type { HomeCard } from '@/shared/api/home-contracts';
import type { QuickExpenseContext } from './quick-expense-sections';

const canRecord = (card: HomeCard) => card.access === 'PARTICIPANT' && card.status === 'ACTIVE';

/**
 * The personal chest to record in when it is the only chest of all contexts, so that there is nothing to pick; otherwise null.
 * `cards` are those of the `current` context. The others are read only while the answer is still open; if one cannot be
 * read the answer is null, and Home offers the choice as usual.
 */
export async function onlyPersonalChest({ cards, current, contexts, load }: {
  cards: HomeCard[]; current: string | null; contexts: QuickExpenseContext[]; load: (groupId: string | null) => Promise<HomeCard[]>;
}): Promise<string | null> {
  const found = cards.filter(canRecord);
  const single = () => found.length === 1 && found[0].mode === 'PERSONAL_EXPENSES' ? found[0].id : null;
  if (found.length > 1 || (found.length === 1 && !single())) return null;
  try {
    const others = await Promise.all(contexts.filter(context => context.groupId !== current).map(context => load(context.groupId)));
    found.push(...others.flat().filter(canRecord));
  } catch { return null; }
  return single();
}
