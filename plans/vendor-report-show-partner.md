# Plan: Show Partner in Retohub Vendor report

## Goal

Add a **Partner** column to the Retohub Vendor data source report
(`/retohub-vendor`) showing the partner name from `partners.name`,
joined via `pt.partner_id = partners.id`.

## Steps

1. [x] Read `partners` table schema — has `id`, `name`.
2. [x] Update `fetchRetohubVendorTransactions` in `retohub-vendor.ts`:
       join `partners p ON p.id = pt.partner_id`, select `p.name AS
       partner_name`. Add to the `UnifiedTransaction.metadata`.
3. [x] Update the page table: add "Partner" column between "Report
       Date" and "Partner TX Id", reading `tx.metadata.partnerName`.
       Update skeleton/empty colspan.
4. [x] Typecheck.
5. [x] Update PROJECT.md column list.
6. [x] Commit on dev.
