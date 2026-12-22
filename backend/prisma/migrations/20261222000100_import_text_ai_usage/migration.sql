-- Import P2 (docs/superpowers/specs/2026-12-22-phase-import-p2-design.md §6.4).
-- Batches can come from a typed sentence, and each user's AI calls are counted per day. Only adds an enum value
-- and a table; nothing existing is rewritten.

-- AlterEnum
ALTER TYPE "ImportSourceKind" ADD VALUE 'TEXT';

-- CreateTable
CREATE TABLE "ai_usage_days" (
    "user_id" UUID NOT NULL,
    "usage_date" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_usage_days_pkey" PRIMARY KEY ("user_id","usage_date"),
    CONSTRAINT "ai_usage_days_count_check" CHECK ("count" >= 0)
);

-- AddForeignKey
ALTER TABLE "ai_usage_days" ADD CONSTRAINT "ai_usage_days_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
