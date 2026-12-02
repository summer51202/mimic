import { expect, it } from 'vitest';
import { milestonePageSchema, pendingMilestonesSchema } from './milestone-contracts';

const id = '00000000-0000-4000-8000-000000000001';
const at = '2026-12-01T10:00:00.000Z';

it('accepts the two milestone shapes and rejects amounts, mixed shapes and inconsistent totals', () => {
  const space = { id, kind: 'POOLED_FUND_ARCHIVED', space_id: null, space_name: 'Fund', occurred_at: at };
  const quest = { id, kind: 'QUEST_BOARD_CLEARED', space_id: null, space_name: null, occurred_at: at };
  expect(milestonePageSchema.parse({ items: [space, quest], next_cursor: null }).items).toHaveLength(2);
  expect(pendingMilestonesSchema.parse({ items: [quest], total: 7 }).total).toBe(7);
  for (const bad of [{ ...space, amount_minor: '100' }, { ...space, space_name: null }, { ...quest, space_name: 'x' },
    { ...quest, kind: 'BIG_SPENDER' }]) {
    expect(milestonePageSchema.safeParse({ items: [bad], next_cursor: null }).success).toBe(false);
  }
  expect(pendingMilestonesSchema.safeParse({ items: [quest, quest], total: 1 }).success).toBe(false);
  expect(pendingMilestonesSchema.safeParse({ items: Array(6).fill(quest), total: 6 }).success).toBe(false);
});
