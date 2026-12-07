import { describe, expect, it } from 'vitest';
import type { HomeCard } from '@/shared/api/home-contracts';
import { needsAttention, orderHomeCards } from './home-order';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const base = { access: 'PARTICIPANT' as const, currency: 'TWD' as const, status: 'ACTIVE' as const, recent_activity: [], latest_recorded: null };
const recorded = (n: number, at: string) => ({ id: id(900 + n), recorded_at: at });

function personal(n: number, extra: Partial<Extract<HomeCard, { mode: 'PERSONAL_EXPENSES' }>> = {}): HomeCard {
  return { ...base, id: id(n), name: `p${n}`, mode: 'PERSONAL_EXPENSES', month: '2026-12', spending_minor: '0', recent_categories: [], ...extra };
}
function shared(n: number, extra: Partial<Extract<HomeCard, { mode: 'SHARED_EXPENSES' }>> = {}): HomeCard {
  return { ...base, id: id(n), name: `s${n}`, mode: 'SHARED_EXPENSES', spending_minor: '0', current_user_position_minor: '0', pending_batch: null, ...extra };
}
function pooled(n: number, extra: Partial<Extract<HomeCard, { mode: 'POOLED_FUND' }>> = {}): HomeCard {
  return { ...base, id: id(n), name: `f${n}`, mode: 'POOLED_FUND', book_balance_minor: '0', pending_reimbursement_minor: '0',
    available_balance_minor: '0', shortfall_minor: '0', next_occurrence: null, ...extra };
}
const governance = (n: number): HomeCard => ({ access: 'GOVERNANCE', id: id(n), name: `g${n}`, mode: 'POOLED_FUND', status: 'ACTIVE' });
const names = (cards: HomeCard[]) => orderHomeCards(cards).participants.map((card) => card.name);

describe('Home chest order (V3)', () => {
  it('flags owing, shortfall, overdue contribution and a settlement in progress', () => {
    const due = (timing: 'UPCOMING' | 'DUE' | 'OVERDUE') => ({ id: id(99), due_on: '2026-12-01', amount_minor: '100', timing });
    const flags = [
      shared(1, { current_user_position_minor: '-1' }), shared(2, { current_user_position_minor: '5' }),
      shared(3, { pending_batch: { id: id(98), period_end: '2026-12-01' } }),
      pooled(4, { shortfall_minor: '1' }), pooled(5, { next_occurrence: due('OVERDUE') }),
      pooled(6, { next_occurrence: due('DUE') }), pooled(7, { next_occurrence: due('UPCOMING') }), personal(8),
    ].map((card) => needsAttention(card as Extract<HomeCard, { access: 'PARTICIPANT' }>));
    expect(flags).toEqual([true, false, true, true, true, false, false, false]);
  });

  it('puts chests needing attention first, each group newest activity first', () => {
    expect(names([
      personal(1, { latest_recorded: recorded(1, '2026-12-06T10:00:00.000Z') }),
      shared(2, { current_user_position_minor: '-300', latest_recorded: recorded(2, '2026-11-01T10:00:00.000Z') }),
      pooled(3, { latest_recorded: recorded(3, '2026-12-07T01:00:00.000Z') }),
      pooled(4, { shortfall_minor: '10', latest_recorded: recorded(4, '2026-12-05T10:00:00.000Z') }),
    ])).toEqual(['f4', 's2', 'f3', 'p1']);
  });

  it('compares recorded instants across offsets and falls back to the latest occurred-on day', () => {
    const activity = (day: string, n: number) => ({ id: id(800 + n), title: 't', occurred_on: day, amount_minor: '1' });
    expect(names([
      personal(1, { recent_activity: [activity('2026-12-01', 1), activity('2026-12-04', 2)] }),
      personal(2, { latest_recorded: recorded(2, '2026-12-03T23:30:00.000-05:00') }),
      personal(3, { latest_recorded: recorded(3, '2026-12-04T03:00:00.000Z') }),
    ])).toEqual(['p2', 'p3', 'p1']);
  });

  it('is stable: equal keys and chests without activity keep the server order', () => {
    const input = [personal(1), shared(2), pooled(3), shared(4, { pending_batch: { id: id(97), period_end: '2026-12-01' } }),
      shared(5, { pending_batch: { id: id(96), period_end: '2026-12-01' } })];
    expect(names(input)).toEqual(['s4', 's5', 'p1', 's2', 'f3']);
    expect(names([...input])).toEqual(names(input));
  });

  it('separates chests the reader only governs', () => {
    const ordered = orderHomeCards([governance(1), personal(2), governance(3)]);
    expect(ordered.participants.map((card) => card.name)).toEqual(['p2']);
    expect(ordered.governance.map((card) => card.name)).toEqual(['g1', 'g3']);
  });
});
