-- CreateTable
CREATE TABLE IF NOT EXISTS "project_mappings" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "match_type" TEXT NOT NULL,
    "match_value" TEXT NOT NULL,
    "project_name" TEXT NOT NULL,

    CONSTRAINT "project_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "project_mappings_match_type_match_value_key" ON "project_mappings"("match_type", "match_value");

-- Seed default mappings
INSERT INTO "project_mappings" ("id", "match_type", "match_value", "project_name")
VALUES
    (gen_random_uuid(), 'item_type', 'uid', 'Reto Hub'),
    (gen_random_uuid(), 'item_type', 'wepay', 'Reto Hub')
ON CONFLICT ("match_type", "match_value") DO NOTHING;
