import { z } from 'zod';

// Phase milestones (spec §4.2). Milestones never carry an amount.
const uuid = z.string().uuid();
export const milestoneKinds = ['SETTLEMENT_ROUND_COMPLETED', 'POOLED_FUND_ARCHIVED', 'QUEST_BOARD_CLEARED'] as const;

export const milestoneItemSchema = z.object({
  id: uuid,
  kind: z.enum(milestoneKinds),
  space_id: uuid.nullable(),
  space_name: z.string().min(1).max(100).nullable(),
  occurred_at: z.iso.datetime({ offset: true }),
}).strict().superRefine((value, ctx) => {
  const personal = value.kind === 'QUEST_BOARD_CLEARED';
  if (personal ? value.space_name !== null || value.space_id !== null : value.space_name === null) {
    ctx.addIssue({ code: 'custom', message: 'MILESTONE_SHAPE_INVALID' });
  }
});

export const milestonePageSchema = z.object({
  items: z.array(milestoneItemSchema).max(20),
  next_cursor: uuid.nullable(),
}).strict();

export const pendingMilestonesSchema = z.object({
  items: z.array(milestoneItemSchema).max(5),
  total: z.number().int().nonnegative().safe(),
}).strict().refine((value) => value.total >= value.items.length, 'MILESTONE_TOTAL_INVALID');

export const celebratedMilestonesSchema = z.object({ celebrated_ids: z.array(uuid) }).strict();

export type MilestoneItem = z.infer<typeof milestoneItemSchema>;
export type MilestoneKind = MilestoneItem['kind'];
export type MilestonePage = z.infer<typeof milestonePageSchema>;
export type PendingMilestones = z.infer<typeof pendingMilestonesSchema>;
