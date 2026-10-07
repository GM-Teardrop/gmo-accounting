# Retohub Vendor DB — adapt to upstream migrations 063–078

## Context

The retohub-vendor production DB is now at alembic revision `b1c2d3e4f5a6`
(migration `078_drop_migration_archives`, remote `main` @ 46dbd88, 2026-09-15).
The local `linked-projects/retohub-vendor` checkout is stale (`uat` @ b56bb45,
2026-06-15, migrations only up to 062).

Upstream moved to a "listing-first" model (bundles, purchase snapshots). The
breaking change for us is **077: `partner_transactions.product_id` dropped**,
replaced by `partner_product_id` (listing FK) + `purchase_snapshot` JSONB.

Verified against the live DB (read-only):
- `SELECT pt.product_id …` → `42703 column pt.product_id does not exist`.
- Status / payment_method / vendor-tx status enums unchanged.
- `created_at` still `timestamp without time zone` (UTC) → timezone logic unchanged.
- `payments`, `vendor_transactions`, `partners` columns unchanged.
- Max 1 `vendor_transactions` row per partner tx (bundles too) → the MIN(vt.id) join is still correct.
- Bundles: 1 partner tx per bundle, `amount` = listing price → revenue math unchanged.
- New vendor `ILOVECOOKING` and partner `ilovecooking` (id 4) appeared (Sep 2026).

## Steps

1. [x] `src/lib/db/retohub-vendor.ts` — remove `pt.product_id`; select
       `pt.partner_product_id` and the single-item product id from the snapshot
       (`CASE WHEN pt.purchase_snapshot->>'kind'='single' THEN (pt.purchase_snapshot->'items'->0->>'product_id')::int END`).
       Metadata: `productId` (nullable) + `partnerProductId` + `purchaseKind`.
       Re-link verified on live DB (2026-10-07): `partner_product_id` is filled on
       100% of rows (2513/2513), `pp.partner_id = pt.partner_id` on all rows, and for
       singles `pp.product_id` = snapshot `items[0].product_id` on 2458/2458.
       Product name = `COALESCE(snapshot.listing_name, pp.display_name, products.name)`
       (no gaps). Joins: `LEFT JOIN partner_products pp ON pp.id = pt.partner_product_id
       LEFT JOIN products pr ON pr.id = pp.product_id` — 1:1, no row duplication
       (Sep 2026: 246 rows = 246 base). Keep vendor from `vendor_transactions`
       (snapshot `vendor_id` only filled on ~7% of rows).
       **Decision (2026-10-07): no JSON — use tables.** `product_id = pp.product_id`
       (NULL ⇒ bundle), name = `COALESCE(pp.display_name, products.name)`, items via
       `LEFT JOIN LATERAL (SELECT count(*), string_agg(name ORDER BY display_order, id)
       FROM partner_product_items ppi JOIN products ON id = ppi.product_id
       WHERE ppi.partner_product_id = pt.partner_product_id)`. Verified all-time:
       product_id and bundle flag match the snapshot on 2513/2513; Sep 2026 rows 246 = 246.
       Item lists match the snapshot on 2506/2513; 7 bundle rows differ (5 COMPLETED
       where the snapshot lost one item id → `null`, the table is more complete; 2 FAILED).
       Caveat: `partner_product_items` is the listing's *current* manifest — if a
       partner edits a bundle, old transactions show the new items. Display only;
       revenue uses `pt.amount`, so totals are unaffected.
2. [x] `src/lib/db/retohub-vendor-items.ts` — remove `pt.product_id` (unused downstream).
3. [x] `mapVendorToGateway` / `types.ts` — decide handling for new vendor `ILOVECOOKING` (currently falls to `"other"`).
4. [x] `prisma/schema/retohub-vendor.prisma` — sync model: drop `productId`, add
       `partnerProductId`, `purchaseSnapshot`, `sessionId`; regenerate client.
5. [ ] Settings data (App DB, user decision): project mapping for partner
       `ilovecooking` → "I Love Cooking", and a partner-share row covering it
       (existing "I Love Cooking" row is `item_type=official` only).
6. [x] Update `linked-projects/retohub-vendor.md` + PROJECT.md.
7. [x] Verify: /retohub-vendor, Monthly Summary, Dashboard (vendor health dot green), /transactions.

## Results (2026-10-07)

- Step 1: query uses `partner_products` + LATERAL over `partner_product_items` (no JSON).
  Metadata adds `partnerProductId`, `productId` (nullable), `isBundle`, `productName`,
  `itemCount`, `itemNames` (" | "-joined), `itemProductIds` (","-joined).
  Vendor page: new **Product** column (bundle badge "Bundle · N items", item names on
  hover); Excel export adds Product / Bundle / Items / Item Product Ids columns.
- Step 3: `ILOVECOOKING` → gateway `ilovecooking` (added to `Gateway` type).
- Step 5: **not done** — App-DB settings for partner `ilovecooking` left for the user.
- Step 7: verified at fetcher level against the live DB (Sep 2026, localbank):
  217 vendor tx (40 bundles, 0 without product name); Monthly Summary feeder 200 items
  / GMV 40,810; summary fetcher OK; `tsc --noEmit` clean; Prisma client regenerated.
  UI not exercised in a browser.
