-- CreateTable
CREATE TABLE IF NOT EXISTS "memos" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "date" DATE NOT NULL,
    "target" TEXT NOT NULL,
    "amount" DECIMAL(12, 2) NOT NULL,
    "description" TEXT NOT NULL,
    "reference" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "memos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "memos_date_idx" ON "memos"("date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "memos_target_idx" ON "memos"("target");
