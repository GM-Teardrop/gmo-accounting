# Plan — Monthly Summary: add "Summary" section

## Goal

Add a new **Summary** section to the Monthly Summary report (in addition to,
not replacing, the existing Reconciliation panel). Renders four labeled
amounts for the filtered period:

1. **เงินเข้า GMO ทั้งหมด** — Σ `grossReceived` over visible months (memo-
   adjusted, same as the Reconciliation card uses → `adjustedGrossReceived`).
2. **รายได้ตาม Project GMO** — Σ `gmv`.
3. **ค่า payment fee GMO** — Σ `paymentFees`.
4. **GMO > GML project ILB** — Σ `partnerShare` over projects where
   `project === "I Love Burger"`.

## Placement

Above the Reconciliation panel, with the same layout pattern (card grid).
Two-line cards: label on top, amount below.

## Steps

1. Plan file — done.
2. Compute the ILB partner-share total from `data → projects` filtered by
   project name `"I Love Burger"` (matches the Settings entry). — done.
3. Render the four cards above the Reconciliation block. — done.
4. Convert the four cards into a single 4-row table (Label | Amount). — done.
5. Make the first row bold with a double underline. — done.
6. Add a solid single underline under the 3rd row (separates "payment fee" from "ILB partner share"). — done.
7. Rename the 4th row label "GMO > GML project ILB" → "> GML: I Love Burger (Partner Share)". — done.
8. Add row 5 "> GML: widthdraw request" — Σ period withdraw gross (`withdrawTotals.gross`). — done.
9. Add row 6 ">ZenAll: CATS & SOUP (Partner Share)" — Σ partnerShare for the "CATS & SOUP" project across the period. — done.
10. Group rows 4 and 5 under a "GMO > GML" sub-header, and row 6 under a "GMO > ZenAll" sub-header. — done.
11. Indent rows under each sub-group header (label gets `pl-10`). — done.
12. Color the first row's amount orange (`text-orange-400`). — done.
13. Switch the first row's amount color to green (`text-emerald-400`). — done.
14. Treat row 1 as the parent of rows 2 and 3 — indent rows 2 and 3 under it. — done.
15. Indent the amount column to the left for any indented row (`pr-10` on the amount cell). — done.
16. Show a sub-group total amount (orange) on each sub-header row — "GMO > GML" = ilbPartnerShareTotal + withdrawTotals.gross; "GMO > ZenAll" = catsPartnerShareTotal. — done.
17. Cap the Summary table width with `max-w-3xl`. — done.
18. Add two final rows: "GMO A/P" = `adjustedSellerPayout − withdrawTotals.gross`; "GMO net income" = row 1 − (gmlTotal + zenAllTotal) − GMO A/P. Net income styled bold + double underline + green like row 1. — done.
19. Color GMO A/P amount orange when positive, green when zero/negative (via new `amountColor` field). — done.
20. Bold the sub-group header rows (GMO > GML, GMO > ZenAll) and the GMO A/P row. — done.
21. Drop the small/uppercase/dim styling from sub-group headers so the bold reads clearly — match regular row size with `text-gray-200` and full padding. — done.
22. Update PROJECT.md changelog + commit.
