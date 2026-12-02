import { MilestoneKind, Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/** QUEST_BOARD_CLEARED is created at most once per user in this window (spec §3, Ed 2026-11-30). */
export const QUEST_BOARD_COOLDOWN_MS = 20 * 60 * 60 * 1000;

/**
 * The space's current participants: open participation, active user and, for a group space, an active
 * group membership. The backfill in migration 20261201000100 uses the same rule.
 */
export async function currentSpaceRecipients(tx: Tx, space: { id: string; groupId: string | null }): Promise<string[]> {
  const rows = await tx.spaceParticipant.findMany({
    where: {
      spaceId: space.id, effectiveTo: null,
      user: { status: 'ACTIVE', ...(space.groupId ? { memberships: { some: { groupId: space.groupId, status: 'ACTIVE' } } } : {}) },
    },
    select: { userId: true }, orderBy: { userId: 'asc' },
  });
  return [...new Set(rows.map(row => row.userId))];
}

/**
 * Records a space milestone inside the caller's transaction (the one that completes the batch or archives
 * the fund). It only adds rows; it never reads or changes accounting state. `(kind, source_id)` is unique,
 * so a replay or a second call for the same source is a no-op.
 */
export async function recordSpaceMilestone(tx: Tx, input: {
  kind: Extract<MilestoneKind, 'SETTLEMENT_ROUND_COMPLETED' | 'POOLED_FUND_ARCHIVED'>;
  space: { id: string; name: string; groupId: string | null };
  sourceId: string;
  occurredAt: Date;
}): Promise<void> {
  const existing = await tx.milestone.findUnique({ where: { kind_sourceId: { kind: input.kind, sourceId: input.sourceId } }, select: { id: true } });
  if (existing) return;
  const recipients = await currentSpaceRecipients(tx, input.space);
  await tx.milestone.create({ data: {
    kind: input.kind, spaceId: input.space.id, sourceId: input.sourceId, spaceNameSnapshot: input.space.name,
    occurredAt: input.occurredAt, recipients: { create: recipients.map(userId => ({ userId })) },
  } });
}
