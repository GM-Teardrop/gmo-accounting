# Plan: Retohub API Sales Breakdown Report

## Context

The existing retohub-api report is **payment-level** — one row per buyer checkout. But a single payment contains multiple **TransactionItems**, each with a different sell type and fee structure:

```
Payment (buyer checkout)
  └─ Transaction (grouped by seller/store)
       └─ TransactionItem (individual item — this is where the sell type lives)
```

### Item Type Categories

#### Escrow (platform as intermediary between buyer & seller)
Items from individual sellers (`dynamic_item.owner`). Platform holds funds, takes `reto_fee` as commission.

| Type | Fulfillment | Notes |
|------|-------------|-------|
| **express** | Instant code delivery (automated) | Seller-owned codes, `dynamic_item.item_type == 'code'` |
| **middleman** | Seller ships → buyer confirms → funds released | Manual delivery with escrow, `dynamic_item.item_type` is other |
| **rav** | RAV marketplace transfer | `dynamic_item.item_type == 'rav'`, with idempotency & retries |

#### 3rd-party / Official (fulfilled via external APIs)
Items from official stores (`item.group.store`). No `dynamic_item`. Platform takes `reto_fee`.

| Type | Fulfillment | Notes |
|------|-------------|-------|
| **kabasakal** | Kabasakal API delivers e-pins | `item.kabasakal_data` present |
| **wepay** | WePay API processes & delivers | `item.wepay_data` present |
| **uid** | UID vendor API (→ retohub-vendor) | `item.uid_data` present. **DUPLICATE** — same tx exists in retohub-vendor |

#### Other

| Type | Fulfillment | Notes |
|------|-------------|-------|
| **dbsync** | Database sync delivery | `dynamic_item.item_type == 'db_sync'` |

### Financial Structure

```
Payment (1 per checkout)
├─ payment_fee          → charged to buyer once, platform keeps this
├─ base_amount_discount → discount on items
├─ payment_fee_discount → discount on fee
│
├─ Transaction A (seller 1)
│  ├─ TransactionItem 1: base_amount (seller gets) + reto_fee (platform gets)
│  └─ TransactionItem 2: base_amount + reto_fee
│
└─ Transaction B (seller 2)
   └─ TransactionItem 3: base_amount + reto_fee
```

| Level | Field | Who gets it |
|-------|-------|-------------|
| **Item** | `ti.base_amount` | Seller |
| **Item** | `ti.reto_fee` | Platform (commission) |
| **Payment** | `p.payment_fee` | Platform (processing fee, once per checkout) |
| **Payment** | `p.base_amount_discount` | Buyer (discount on items) |
| **Payment** | `p.payment_fee_discount` | Buyer (discount on fee) |

**Buyer total** = `SUM(ti.base_amount + ti.reto_fee)` + `p.payment_fee` - discounts
**Platform earns** = `SUM(ti.reto_fee)` + `p.payment_fee` - `p.payment_fee_discount`
**Sellers receive** = `SUM(ti.base_amount)` (per seller)

Note: `payment_fee` belongs to the Payment level (1 per checkout), not per item. In the item-level table, show it on the first item row of each payment to avoid double-counting.

### Duplicate Warning
- **uid** items in retohub-api = `partner_transactions` in retohub-vendor (same money, two records)
- Report should flag uid items with this note

---

## Report Design

### Location
- Route: `/reports/sales-breakdown`
- Nav: Under **Reports** section
- Data source: retohub-api DB, queried at TransactionItem level (not Payment level)

### Query
```sql
SELECT
  ti.id, ti.type, ti.base_amount, ti.reto_fee, ti.quantity, ti.status AS item_status,
  ti.transaction_item_display_id,
  t.id AS transaction_id, t.transaction_display_id, t.status AS tx_status,
  p.id AS payment_id, p.payment_display_id, p.status AS payment_status,
  p.payment_type, p.payment_fee, p.paid_date, p.created_at,
  {reportDateExpr} AS reporting_date
FROM account_v2_transactionitem ti
JOIN account_v2_transaction t ON t.id = ti.transaction_id
JOIN account_v2_payment p ON p.id = t.payment_id
WHERE 1=1
  AND {date filter on reporting_date}
  AND {payment status filter}
  AND {item type filter}
  AND {category filter — escrow / 3rd-party / all}
ORDER BY p.paid_date DESC NULLS LAST, ti.id
```

### Summary Bar
| Metric | Calculation | Notes |
|--------|-------------|-------|
| **GMV** | `SUM(ti.base_amount + ti.reto_fee)` | Total item value (before payment fee) |
| **Payment Fees** | `SUM(DISTINCT p.payment_fee)` | Once per payment, deduplicated |
| **Platform Revenue** | `SUM(ti.reto_fee)` + payment fees | Commission + processing |
| **Seller Payout** | `SUM(ti.base_amount)` | What sellers receive |
| **Items** | `COUNT(ti.id)` | |

### Table Columns
| Column | Source | Notes |
|--------|--------|-------|
| Report Date | `reporting_date` | Same timezone logic as other reports |
| Payment Id | `p.payment_display_id` | Buyer's checkout |
| Category | derived from `ti.type` | Escrow / 3rd-party / Other |
| Item Type | `ti.type` | express, middleman, uid, etc. |
| GMV | `base_amount + reto_fee` | Item price buyer paid |
| Commission | `ti.reto_fee` | Platform commission on this item |
| Seller Payout | `ti.base_amount` | What seller gets |
| Payment Fee | `p.payment_fee` | Show only on first item row per payment |
| Qty | `ti.quantity` | |
| Item Status | `ti.status` | waiting/delivery/sent/received/cancel |
| Payment Status | `p.status` | paid/pending/canceled |
| Method | `p.payment_type` | qrCode/scbBank/kBank/mastercardVisa |

### Filters
- **Date range** + timezone mode (same shared picker)
- **Category**: Escrow, 3rd-party, All (default: all)
- **Item type**: express, middleman, rav, kabasakal, wepay, uid, dbsync (default: all)
- **Payment status**: paid, pending, canceled (default: paid)
- **Search**: payment_display_id or transaction_item_display_id

---

## Implementation Steps
- [ ] 1. Create DB query function `app/src/lib/db/retohub-api-items.ts`
- [ ] 2. Create API route `app/src/app/api/reports/sales-breakdown/route.ts`
- [ ] 3. Create page `app/src/app/reports/sales-breakdown/page.tsx`
- [ ] 4. Add to nav under Reports section
- [ ] 5. Update PROJECT.md
- [ ] 6. Commit
