# Plan: Seller payout only for escrow types

## Change
Only middleman and rav are escrow (platform holds funds for seller).
All other types (express, kabasakal, wepay, uid, dbsync) have seller payout = 0.

## Categories updated
- escrow: express, middleman, rav, dbsync (seller payout applies)
- 3rd-party: kabasakal, wepay, uid, official (seller payout = 0)

## Steps
- [x] Update ITEM_CATEGORY and add ESCROW_TYPES in retohub-api-items.ts
- [x] Add sellerPayout field computed from ESCROW_TYPES
- [x] Update summary to use item.sellerPayout
- [x] Update page: category colors, category list, table cell
- [x] Commit
