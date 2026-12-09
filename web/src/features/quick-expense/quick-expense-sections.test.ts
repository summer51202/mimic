import { describe, expect, it } from 'vitest';
import { orderQuickExpenseSections, parseRecent, pushRecent, quickExpenseContexts } from './quick-expense-sections';

describe('quick expense sections', () => {
  it('lists personal first, then every active group in /groups order', () => {
    const contexts = quickExpenseContexts([{ id: 'g1', name: '旅伴', status: 'active' }, { id: 'g2', name: '舊團', status: 'archived' }, { id: 'g3', name: '室友' }]);
    expect(contexts).toEqual([{ groupId: null, name: null }, { groupId: 'g1', name: '旅伴' }, { groupId: 'g3', name: '室友' }]);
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
