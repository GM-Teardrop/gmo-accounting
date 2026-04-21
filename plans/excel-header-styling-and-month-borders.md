# Excel — header styling on every tab + month/project dividers

## Goal
1. **Every header row in every export tab** (across all reports) — bold text on a
   light-gray fill, so the header is visually distinct from data.
2. **Monthly Summary Sales tab** — replace the current single border between
   months with a **double bottom border** under each month-total row, and add a
   **single bottom border** under each project row to separate projects within
   a month.

## Helper changes
- `exportToExcel` — when `hasHeader: true`, add a fixed light-gray fill
  (`FFD9D9D9`) to row 1 in addition to the existing bold. No new option
  required; this keeps every report's header consistent.
- New `ExcelSheet.doubleBorderBottomRows?: number[]` — like `borderBottomRows`
  but uses ExcelJS `style: "double"`.

## Monthly Summary Sales tab
- Track `projectRowIdxs` while building the rows (currently only month rows
  are tracked).
- Stop using `monthLastRowIdxs` for `borderBottomRows`.
- New: `doubleBorderBottomRows: monthRowIdxs`.
- New: `borderBottomRows: projectRowIdxs`.

Other tabs (Reconciliation, Withdraws, and the per-report sheets in other
pages) get the styled header automatically without further wiring.

## Steps
1. [x] Helper — add header fill + `doubleBorderBottomRows`.
2. [x] Monthly Summary — track `projectRowIdxs`; swap Sales-tab borders to
   `doubleBorderBottomRows: monthRowIdxs` + `borderBottomRows: projectRowIdxs`.
3. [x] PROJECT.md.
4. [x] Commit on `dev`.
