-- Partner Shares — global config moved from app/config/partner-shares.json
CREATE TABLE IF NOT EXISTS "partner_shares" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "project_name" TEXT NOT NULL,
    "item_type" TEXT,
    "start_date" DATE,
    "share_percent" NUMERIC(5,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_shares_pkey" PRIMARY KEY ("id")
);

-- Uniqueness on (project_name, item_type, start_date) treating NULLs as a
-- single canonical value so two rows can't share the exact same triple.
CREATE UNIQUE INDEX IF NOT EXISTS "partner_shares_project_type_date_key"
    ON "partner_shares" (
        "project_name",
        COALESCE("item_type", ''),
        COALESCE("start_date", '0001-01-01'::date)
    );

-- Vendor Exclude Partners — global config moved from
-- app/config/vendor-exclude-partners.json
CREATE TABLE IF NOT EXISTS "vendor_exclude_partners" (
    "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
    "partner_id" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vendor_exclude_partners_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "vendor_exclude_partners_partner_id_key"
    ON "vendor_exclude_partners" ("partner_id");
