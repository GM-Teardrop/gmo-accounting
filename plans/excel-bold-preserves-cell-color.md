# Excel — keep per-cell font color when row is bolded / highlighted

## Problem
In `exportToExcel`, `boldRows` and `highlightRows` set `row.font = { bold: true }`,
which in ExcelJS replaces the row-level font object and effectively overrides
per-cell font color set earlier by `columnStyles`. Result: the TOTAL row in
Monthly Summary Sales loses the amber Partner Share and emerald Platform Revenue
text.

## Fix
In the helper, change `boldRows` and `highlightRows` from setting `row.font` to
iterating cells and merging into `cell.font` (preserving each cell's color).

Order of application stays the same:
1. `columnStyles` writes per-column font color into individual cells.
2. `boldRows` / `highlightRows` merge `bold: true` into each cell's existing
   `cell.font`, keeping the color.

## Steps
1. [x] Switch `boldRows` and `highlightRows` to per-cell font merging in `excel-export.ts`.
2. [x] PROJECT.md (short note).
3. [x] Commit on `dev`.
