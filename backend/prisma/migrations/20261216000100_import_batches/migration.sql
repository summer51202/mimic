-- Import P1 (docs/superpowers/specs/2026-12-15-phase-import-p1-design.md §8).
-- One import into a personal space is one batch; its expense records carry import_batch_id so the batch can be
-- undone as a whole. Existing records keep NULL (no backfill). Only adds a table, an enum, a nullable column and indexes.

-- CreateEnum
CREATE TYPE "ImportSourceKind" AS ENUM ('CSV');

-- CreateTable
CREATE TABLE "import_batches" (
    "id" UUID NOT NULL,
    "space_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "source_kind" "ImportSourceKind" NOT NULL,
    "source_name" VARCHAR(200) NOT NULL,
    "row_count" INTEGER NOT NULL,
    "total_minor" BIGINT NOT NULL,
    "request_id" UUID NOT NULL,
    "payload_hash" VARCHAR(64) NOT NULL,
    "response" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "undone_at" TIMESTAMPTZ(6),
    "undone_by_id" UUID,
    "undo_request_id" UUID,
    "undo_response" JSONB,

    CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "import_batches_row_count_check" CHECK ("row_count" > 0),
    CONSTRAINT "import_batches_total_check" CHECK ("total_minor" > 0),
    CONSTRAINT "import_batches_undo_check" CHECK (("undone_at" IS NULL) = ("undone_by_id" IS NULL))
);

-- AlterTable
ALTER TABLE "expense_records" ADD COLUMN "import_batch_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "import_batches_space_id_request_id_key" ON "import_batches"("space_id", "request_id");

-- CreateIndex
CREATE INDEX "import_batches_space_id_created_at_idx" ON "import_batches"("space_id", "created_at");

-- CreateIndex
CREATE INDEX "expense_records_import_batch_id_idx" ON "expense_records"("import_batch_id");

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_space_id_fkey" FOREIGN KEY ("space_id") REFERENCES "financial_spaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_undone_by_id_fkey" FOREIGN KEY ("undone_by_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_records" ADD CONSTRAINT "expense_records_import_batch_id_fkey" FOREIGN KEY ("import_batch_id") REFERENCES "import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
