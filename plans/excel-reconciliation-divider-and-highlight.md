# Excel Reconciliation tab — divider line + highlighted totals

## Goal
On the Monthly Summary Excel export's **Reconciliation** tab:
1. Draw a horizontal divider (bottom border on the row) between the two
   reconciliation sections so the boundary is obvious in Excel.
2. Highlight (bold + light yellow fill) each section's "Difference" total row.

## Changes

### `src/lib/excel-export.ts` — extend the helper
Add optional, 0-indexed row references on `ExcelSheet`:
- `boldRows?: number[]` — render row in bold.
- `highlightRows?: number[]` — bold + light-yellow fill (for totals).
- `borderBottomRows?: number[]` — thin gray bottom border (section divider).

Indices are 0-based and refer to the `rows` array as passed in (header included
when `hasHeader` is true). After `addRow`, look up the ExcelJS row by
`i + 1` and apply the styles.

### `src/app/reports/monthly-summary/page.tsx` — wire styles
**Reconciliation tab:**
- Section 1 ends at index 3 (Sales Received vs Payment Gateway / Difference).
- Section 2 ends at index 6 (Withdraws Period Seller A/P / Difference).
- `borderBottomRows: [3]` — underline under the end of section 1.
- `highlightRows: [3, 6]` — both Difference rows.

**Withdraws tab — column text colors (matching the in-page coloring):**
Add per-column font color support. Withdraws columns:
- col 5 = 3rd Party Fee → amber (`text-amber-300/80` in the report → ARGB `FFD97706` for Excel readability).
- col 6 = Platform Fee Income → emerald (`text-emerald-300` → ARGB `FF059669`).

Sales tab is unchanged.

## Helper extension
Add to `ExcelSheet`:
- `columnStyles?: Record<number, { font?: { color?: string; bold?: boolean } }>` — per-column styling applied to every data row (excludes the header when `hasHeader` is true).

## Steps
1. [x] Extend `ExcelSheet` (boldRows, highlightRows, borderBottomRows, fillRows, fontColorRows, columnStyles) + apply in `exportToExcel`.
2. [x] Add `borderBottomRows` + `highlightRows` to the Reconciliation sheet config in Monthly Summary.
3. [x] Add `columnStyles` (amber 3rd Party Fee + emerald Platform Fee Income) + bold/highlight TOTAL row to the Withdraws sheet config.
4. [x] **Sales tab follow-up** — drop the Level column; convey hierarchy via bold month rows + bottom border between months; bold + yellow-highlight TOTAL row; amber/emerald `columnStyles` on Partner Share + Platform Revenue.
5. [x] PROJECT.md.
6. [x] Commit on `dev`.
