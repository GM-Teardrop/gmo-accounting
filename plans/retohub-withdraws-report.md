# Plan: Retohub Withdraws Report (Data Sources)

## Goal

Add a new **Retohub Withdraws** report under the Data Sources nav group. It shows
withdraw transactions from the retohub-api database — rows from
`user_wallettransaction` where `type = 'withdraw'`.

## Source

Django model: `user.models.WalletTransaction` → table `user_wallettransaction`.

Relevant columns:
- `id` — int PK
- `wallet_id` → `user_wallet.user_id` → `user_user.email` (who requested the withdraw)
- `amount` (float, net amount paid out after platform fee)
- `total_amount` (float, gross amount deducted from the wallet)
- `type` (`withdraw` | `transfer`) — filter `= 'withdraw'`
- `status` (`pending` | `success` | `reject` | `cancel` | `waiting_confirmation`)
- `description` (nullable)
- `reference_no` (nullable)
- `transfer_transaction_id` (nullable)
- `created_at` — timestamptz
- `submitted_to_bank_at` — nullable timestamptz
- `bank_transfer_confirmed_at` — nullable timestamptz

Fee = `total_amount - amount`.

Joins:
```sql
FROM user_wallettransaction w
JOIN user_wallet wal  ON wal.id = w.wallet_id
JOIN user_user u      ON u.id  = wal.user_id
WHERE w.type = 'withdraw'
```

## Architecture

Model after the existing Retohub API report:

- **DB layer**: `app/src/lib/db/retohub-withdraws.ts`
  - Exports `fetchRetohubWithdraws(filter)` using raw SQL via
    `getRetohubApiClient().$queryRawUnsafe(...)`.
  - Reuses the same timezone pattern as `retohub-api-items.ts` (`created_at` is
    timestamptz — single `AT TIME ZONE` conversion).
  - Returns an array of `WithdrawRow` with all display fields plus the derived fee.
- **API route**: `app/src/app/api/retohub-withdraws/route.ts` — GET with query
  params (`from`, `to`, `mode`, `status` (multi), `search`, `page`, `limit`).
  Server-side filtering + pagination; returns `data`, `total`, `totalAmount`,
  `totalFee`, `totalNet`, `page`, `limit`, `totalPages`.
- **Page**: `app/src/app/retohub-withdraws/page.tsx` — mirrors
  `/retohub-api/page.tsx` layout (date picker, status pills, search, summary
  bar, table, pagination).
- **Nav**: add link under **Data Sources** with a relevant lucide icon
  (`Banknote` or `ArrowDownToLine`).

## Columns (Withdraws table)

| Column | Source |
|---|---|
| Report Date | `created_at` via `reportDateExpr` |
| ID | `w.id` |
| User Email | `u.email` |
| Total (Gross) | `w.total_amount` |
| Fee | `w.total_amount - w.amount` |
| Net | `w.amount` |
| Status | `w.status` |
| Reference No | `w.reference_no` |
| Submitted To Bank | `w.submitted_to_bank_at` |
| Confirmed At | `w.bank_transfer_confirmed_at` |
| Created | `w.created_at` |

Summary: count + sum(total_amount), sum(fee), sum(amount). Default status
filter: **all** (withdraws have multiple meaningful statuses; user can narrow
with pills like `pending`, `success`, `reject`, `cancel`,
`waiting_confirmation`).

## Steps

1. [x] Read CLAUDE.md, PROJECT.md, retohub-api.md, existing retohub-api report
       files, and the Django `WalletTransaction` model to confirm table + columns.
2. [x] Create `app/src/lib/db/retohub-withdraws.ts` with `WithdrawRow`,
       `WithdrawFilter`, and `fetchRetohubWithdraws()`.
3. [x] Create `app/src/app/api/retohub-withdraws/route.ts` with GET handler
       (date range, status, search, pagination).
4. [x] Create `app/src/app/retohub-withdraws/page.tsx` modelled on
       `/retohub-api/page.tsx`.
5. [x] Add nav entry under **Data Sources** in `app/src/app/nav.tsx`.
6. [x] Typecheck.
7. [x] Update PROJECT.md (structure + new section + changelog).
8. [x] Git commit on dev.
