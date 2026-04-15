# Plan: Fix Retohub Withdraws — schema-drift resilient query

## Problem

Live retohub-api DB errors with `column w.submitted_to_bank_at does not exist`.
These were added in migration `0045_wallettransaction_bank_transfer_confirmed_at_and_more.py`
which is not applied on the target DB. Earlier migrations also added
`total_amount` (0044) and `reference_no` / `transfer_transaction_id` (0042).
Any of these could be absent depending on the target's migration level.

## Fix (chosen approach)

Instead of hard-coding a minimum schema, probe `information_schema.columns` once
per process to find out which columns `user_wallettransaction` actually has, then
build the `SELECT` dynamically:

- Required columns (assumed present since the table itself exists): `id`,
  `wallet_id`, `amount`, `type`, `status`, `created_at`.
- Optional columns — use `NULL::<type>` when absent:
  `total_amount` (falls back to `amount`), `description`, `reference_no`,
  `transfer_transaction_id`, `submitted_to_bank_at`, `bank_transfer_confirmed_at`.
- Search clause only includes optional text columns that exist.
- Columns cache is kept for the lifetime of the Node process — if migrations run
  while the app is up, a restart picks them up.

This keeps the report working against any migration level from 0033 onward and
leaves the full UI intact; cells for missing columns simply render `—`.

## Steps

1. [x] Confirm column names + migration levels via model + `0042/0044/0045`
       migration files.
2. [x] Rewrite `fetchRetohubWithdraws` to probe `information_schema.columns` and
       build a dynamic `SELECT` with `NULL` fallbacks + dynamic search clause.
3. [x] Verify join tables are correct (`user_wallet`, `user_user` — confirmed
       via `AUTH_USER_MODEL = "user.User"`).
4. [x] Typecheck — clean.
5. [x] Git commit on dev.

## Notes

- Page UI unchanged. `formatDateForMode(null, ...)` already renders `—`, so
  missing timestamp columns just show a dash.
- No PROJECT.md column changes needed since the visible columns stayed the same.
