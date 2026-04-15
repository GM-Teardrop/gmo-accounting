# Plan: A/P accounting-view sign convention (final)

## User's convention

> Accounting view — A/P is debt. Debt is shown as a negative number.
> Each sale increases the debt (makes balance more negative) → payout shown as **−**.
> Each withdraw reduces the debt (less negative) → net withdraw shown as **+**.
> The withdraw fee is also part of the withdraw (came out of the seller's
> wallet), so it also reduces debt → fee shown as **+**.

Formula (conceptual):

    opening + (−payout) + (+net) + (+fee) = closing

With raw `payout > gross_withdraws` in the period (the current data) the
displayed sum won't always literally reconcile to zero — the A/P balance
computation uses a limited view of seller credits (escrow `base_amount`
only) and some wallets have credit sources we don't track. But the
**direction** and **signs** match the user's accounting-view mental
model, which is the ask.

## Changes

Page UI only:

| Card | Prev prefix | New prefix | New color |
|---|---|---|---|
| Period Seller Payout | `+` emerald | `−` rose | rose |
| Period Withdraws (net) | `−` rose | `+` emerald | emerald |
| Period Withdraw Fee | `−` rose | `+` emerald | emerald |

No change to the underlying `AccountsPayableSummary` numbers — those are
still positive magnitudes; the UI flips the prefix.

## Steps

1. [x] Flip the three prefix symbols and colors in
       `app/src/app/retohub-withdraws/page.tsx`.
2. [x] Update captions so each card's explanation matches the new sign
       interpretation.
3. [x] Typecheck.
4. [x] Update PROJECT.md A/P section.
5. [x] Commit on dev.
