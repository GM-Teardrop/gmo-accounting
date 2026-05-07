-- Partner Mappings — drives the Summary section on Monthly Summary.
CREATE TABLE IF NOT EXISTS "partner_mappings" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "partner_name" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_value" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_mappings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "partner_mappings_uniq"
    ON "partner_mappings" (
        "partner_name",
        "source_type",
        COALESCE("source_value", '')
    );

-- Seed defaults so the Summary section keeps its current shape on first run.
INSERT INTO "partner_mappings" ("partner_name", "source_type", "source_value", "sort_order")
VALUES
    ('GML',    'project',        'I Love Burger', 0),
    ('GML',    'withdraw_gross', NULL,            1),
    ('ZenAll', 'project',        'CATS & SOUP',   0)
ON CONFLICT ("partner_name", "source_type", COALESCE("source_value", '')) DO NOTHING;
