import { describe, expect, it, vi } from 'vitest';
import type { HomeCard } from '@/shared/api/home-contracts';
import { onlyPersonalChest } from './only-chest';

const card = (id: string, mode = 'PERSONAL_EXPENSES', over: object = {}) => ({ access: 'PARTICIPANT', status: 'ACTIVE', id, mode, ...over }) as HomeCard;
const contexts = [{ groupId: null, name: null }, { groupId: 'g', name: '旅伴' }];
const find = (cards: HomeCard[], others: HomeCard[] | Error = [], current: string | null = null) => {
  const load = vi.fn(async () => { if (others instanceof Error) throw others; return others; });
  return { load, result: onlyPersonalChest({ cards, current, contexts, load }) };
};

describe('the only chest to record in', () => {
  it('is a personal chest with no other chest in any context', async () => {
    expect(await find([card('a')]).result).toBe('a');
    expect(await find([card('a'), card('old', undefined, { status: 'ARCHIVED' })], [card('s', 'SHARED_EXPENSES', { access: 'GOVERNANCE' })]).result).toBe('a');
    const group = find([], [card('a')], 'g');
    expect(await group.result).toBe('a');
    expect(group.load).toHaveBeenCalledExactlyOnceWith(null);
  });
  it('is nothing when there is a choice, no chest, only a shared one, or a context that cannot be read', async () => {
    const two = find([card('a'), card('b')]);
    expect(await two.result).toBeNull();
    expect(two.load).not.toHaveBeenCalled();
    expect(await find([card('a')], [card('s', 'SHARED_EXPENSES')]).result).toBeNull();
    expect(await find([]).result).toBeNull();
    expect(await find([card('s', 'SHARED_EXPENSES')]).result).toBeNull();
    expect(await find([card('a')], new Error('offline')).result).toBeNull();
  });
});
