-- Phase milestones (docs/superpowers/specs/2026-11-30-phase-milestone-celebration-design.md §3, §4.1).
-- Milestones record bookkeeping progress only (settled rounds, archived funds, a cleared quest board);
-- they never carry or compare amounts. Each recipient celebrates once (celebrated_at).

-- CreateEnum
CREATE TYPE "MilestoneKind" AS ENUM ('SETTLEMENT_ROUND_COMPLETED', 'POOLED_FUND_ARCHIVED', 'QUEST_BOARD_CLEARED');

-- AlterTable: edge detection for QUEST_BOARD_CLEARED (§3.1). Existing users start closed.
ALTER TABLE "User" ADD COLUMN     "quest_board_open" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "milestones" (
    "id" UUID NOT NULL,
    "kind" "MilestoneKind" NOT NULL,
    "space_id" UUID,
    "source_id" UUID,
    "user_id" UUID,
    "space_name_snapshot" VARCHAR(100),
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "milestone_recipients" (
    "milestone_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "celebrated_at" TIMESTAMPTZ(6),

    CONSTRAINT "milestone_recipients_pkey" PRIMARY KEY ("milestone_id","user_id")
);

-- CreateIndex
CREATE INDEX "milestones_user_id_kind_occurred_at_idx" ON "milestones"("user_id", "kind", "occurred_at");

-- CreateIndex: (kind, source_id) is unique whenever source_id is set (NULLs never collide).
CREATE UNIQUE INDEX "milestones_kind_source_id_key" ON "milestones"("kind", "source_id");

-- CreateIndex
CREATE INDEX "milestone_recipients_user_id_celebrated_at_idx" ON "milestone_recipients"("user_id", "celebrated_at");

-- AddForeignKey
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "financial_spaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestone_recipients" ADD CONSTRAINT "milestone_recipients_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestone_recipients" ADD CONSTRAINT "milestone_recipients_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Two shapes only: a space milestone (space, source, name snapshot) or a personal quest-board milestone (user).
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_shape_check" CHECK (
  ("kind" = 'QUEST_BOARD_CLEARED' AND "user_id" IS NOT NULL AND "space_id" IS NULL
    AND "source_id" IS NULL AND "space_name_snapshot" IS NULL)
  OR ("kind" <> 'QUEST_BOARD_CLEARED' AND "user_id" IS NULL AND "space_id" IS NOT NULL
    AND "source_id" IS NOT NULL AND "space_name_snapshot" IS NOT NULL)
);

-- Backfill (§4.1): completed shared settlement rounds and archived pooled funds that already exist.
-- occurred_at keeps the original completion / archive time.
INSERT INTO "milestones" ("id", "kind", "space_id", "source_id", "space_name_snapshot", "occurred_at")
SELECT gen_random_uuid(), 'SETTLEMENT_ROUND_COMPLETED', b."space_id", b."id", s."name", COALESCE(b."completed_at", b."created_at")
FROM "shared_settlement_batches" b
JOIN "financial_spaces" s ON s."id" = b."space_id"
WHERE b."status" = 'COMPLETED' AND s."mode" = 'SHARED_EXPENSES';

INSERT INTO "milestones" ("id", "kind", "space_id", "source_id", "space_name_snapshot", "occurred_at")
SELECT gen_random_uuid(), 'POOLED_FUND_ARCHIVED', s."id", s."id", s."name", COALESCE(s."archived_at", s."updated_at")
FROM "financial_spaces" s
WHERE s."status" = 'ARCHIVED' AND s."mode" = 'POOLED_FUND';

-- Recipients are the space's current participants (same rule as at run time: open participation, active
-- user, active group membership for group spaces). They are marked celebrated now, so nobody is shown a
-- celebration for history. QUEST_BOARD_CLEARED is never backfilled.
INSERT INTO "milestone_recipients" ("milestone_id", "user_id", "celebrated_at")
SELECT DISTINCT m."id", p."user_id", CURRENT_TIMESTAMP
FROM "milestones" m
JOIN "financial_spaces" s ON s."id" = m."space_id"
JOIN "space_participants" p ON p."space_id" = s."id" AND p."effective_to" IS NULL
JOIN "User" u ON u."id" = p."user_id" AND u."status" = 'ACTIVE'
WHERE s."group_id" IS NULL OR EXISTS (
  SELECT 1 FROM "group_members" gm
  WHERE gm."group_id" = s."group_id" AND gm."user_id" = p."user_id" AND gm."status" = 'ACTIVE'
);
