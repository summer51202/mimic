import { describe, expect, it, vi } from 'vitest';
import type { HomeResponse } from '@/shared/api/home-contracts';
import { loadQuickExpenseSections, orderQuickExpenseSections, parseRecent, pushRecent } from './quick-expense-sections';

const home = (label: string) => ({ cards: [{ id: label }] }) as unknown as HomeResponse;

describe('quick expense sections', () => {
  it('reads personal and every active group, reusing the context Home already loaded', async () => {
    const load = vi.fn(async (groupId?: string) => home(groupId ?? 'personal'));
    const sections = await loadQuickExpenseSections({
      groups: [{ id: 'g1', name: '旅伴', status: 'active' }, { id: 'g2', name: '舊團', status: 'archived' }, { id: 'g3', name: '室友' }],
      selectedGroupId: 'g1', home: home('current'), load,
    });
    expect(sections.map(({ groupId, name }) => [groupId, name])).toEqual([[null, null], ['g1', '旅伴'], ['g3', '室友']]);
    expect(sections[1].cards).toEqual([{ id: 'current' }]);
    expect(load.mock.calls.map(([groupId]) => groupId)).toEqual([undefined, 'g3']);
  });

  it('leaves out a context that fails to load instead of failing Home', async () => {
    const load = vi.fn(async (groupId?: string) => { if (groupId === 'g2') throw new Error('down'); return home(groupId ?? 'personal'); });
    const sections = await loadQuickExpenseSections({
      groups: [{ id: 'g1', name: 'A' }, { id: 'g2', name: 'B' }], selectedGroupId: null, home: home('personal-now'), load,
    });
    expect(sections.map(({ groupId }) => groupId)).toEqual([null, 'g1']);
    expect(sections[0].cards).toEqual([{ id: 'personal-now' }]);
  });

  it('puts recently used chests first inside a section and the section with the latest use first', () => {
    const sections = [
      { key: 'personal', cards: [{ id: 'p1' }, { id: 'p2' }] },
      { key: 'g1', cards: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
      { key: 'g2', cards: [{ id: 'x' }] },
    ];
    const ordered = orderQuickExpenseSections(sections, ['c', 'p2', 'a']);
    expect(ordered.map(({ key, cards }) => [key, cards.map(({ id }) => id)])).toEqual([
      ['g1', ['c', 'a', 'b']],
      ['personal', ['p2', 'p1']],
      ['g2', ['x']],
    ]);
  });

  it('keeps the server order when nothing was used yet', () => {
    const sections = [{ key: 'personal', cards: [{ id: 'p1' }, { id: 'p2' }] }, { key: 'g1', cards: [{ id: 'a' }] }];
    expect(orderQuickExpenseSections(sections, [])).toEqual(sections);
  });

  it('keeps a bounded most-recent-first list and reads the earlier single-id key', () => {
    expect(parseRecent('', 'old')).toEqual(['old']);
    expect(parseRecent('["b","a"]', 'a')).toEqual(['b', 'a']);
    expect(parseRecent('not json', '')).toEqual([]);
    expect(pushRecent(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    expect(pushRecent(Array.from({ length: 20 }, (_, index) => `${index}`), 'new')).toHaveLength(20);
  });
});
