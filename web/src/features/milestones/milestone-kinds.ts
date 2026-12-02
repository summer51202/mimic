import type { MilestoneKind } from '@/shared/api/milestone-contracts';

/** Per kind: the approved 48 px icon (served under icons/ui) and the message key suffix. */
export const milestoneKindView = {
  SETTLEMENT_ROUND_COMPLETED: { icon: 'milestone-settlement-round', key: 'settlementRound' },
  POOLED_FUND_ARCHIVED: { icon: 'milestone-fund-archived', key: 'fundArchived' },
  QUEST_BOARD_CLEARED: { icon: 'milestone-quest-board-cleared', key: 'questBoardCleared' },
} as const satisfies Record<MilestoneKind, { icon: string; key: string }>;
