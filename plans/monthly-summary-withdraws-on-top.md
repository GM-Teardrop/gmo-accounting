# Plan: Move Withdraws table above Sales in Monthly Summary

Trivial reorder — swap the two tables in
`app/src/app/reports/monthly-summary/page.tsx` so the Withdraws table
renders first, then the Sales breakdown table below it. Add a "Sales"
heading above the existing sales table to mirror the "Withdraws"
heading on the new top section.

## Steps

1. [x] Move the `<h2>Withdraws</h2>` + withdraws `<div>` block above
       the sales `<div>` block.
2. [x] Add a matching `<h2>Sales</h2>` above the sales table for
       symmetry.
3. [x] Typecheck.
4. [x] Commit on dev. (No PROJECT.md change needed — order tweak only.)
