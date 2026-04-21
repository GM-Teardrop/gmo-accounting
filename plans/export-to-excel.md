# Export to Excel — buttons on every report page

## Goal
Add a single "Export to Excel" button to each report page. Clicking it
downloads an `.xlsx` file with one sheet/tab per visible table on the page.
Header/summary panels (e.g. Retohub Withdraws A/P bar, Monthly Summary
Reconciliation panel) become their own tab.

## Reports + tabs

| Report | Tabs |
|--------|------|
| Dashboard (`/`) | Summary |
| Payment Gateway (`/transactions`) | Transactions |
| Retohub API (`/retohub-api`) | Transactions |
| Retohub Withdraws (`/retohub-withdraws`) | A/P Summary, Withdraws |
| Retohub Vendor (`/retohub-vendor`) | Transactions |
| Sales Breakdown (`/reports/sales-breakdown`) | Summary, Items |
| Monthly Summary (`/reports/monthly-summary`) | Reconciliation, Withdraws, Sales |

## Library
`exceljs` (browser-friendly, well-maintained, supports `xlsx.writeBuffer()`).

## Shared helper
`app/src/lib/excel-export.ts`:
```ts
export interface ExcelSheet { name: string; rows: Cell[][]; columnWidths?: number[]; }
export async function exportToExcel(filename: string, sheets: ExcelSheet[]): Promise<void>
```
- Builds a workbook, adds each sheet, then triggers a browser download via
  `Blob` + temporary `<a>` element.
- Sheet names truncated to 31 chars (Excel limit).
- All data is taken from the page's current React state — no extra API calls.

## Steps
1. [x] `npm install exceljs` in `app/`.
2. [x] Create `app/src/lib/excel-export.ts` (helper + types + download logic).
3. [x] Add a small reusable `ExportButton` component, or inline button per page. (Decision: inline button per page — duplication is minimal.)
4. [x] Wire export to **Monthly Summary** (3 tabs).
5. [x] Wire export to **Sales Breakdown** (2 tabs).
6. [x] Wire export to **Retohub Withdraws** (2 tabs).
7. [x] Wire export to **Payment Gateway**, **Retohub API**, **Retohub Vendor** (1 tab each).
8. [x] Wire export to **Dashboard** (Summary tab).
9. [x] PROJECT.md (single changelog entry).
10. [x] Commit on `dev`.

## Notes
- Filename pattern: `<report-slug>-<dateFrom>-<dateTo>.xlsx` (or just `<report-slug>.xlsx` for Dashboard).
- For tables with hierarchical rows (Monthly Summary Sales: month → project → category → type), flatten with an indent column and a level column so the structure is clear in Excel without merged cells.
- Numeric columns are exported as numbers (not formatted strings) so Excel can sum them.
- Date columns exported as raw `Date` objects so Excel formats them correctly.

## Side fixes (cleanup of pre-existing errors surfaced by tsc)
- [x] `src/lib/date-utils.ts` — `TimeMode` was re-exported but not imported, so it wasn't in scope (TS2304 in 4 places + TS2366 from non-exhaustive switch). Added a real `import type { TimeMode } from "./types"` alongside the re-export.
- [x] `src/app/transactions/page.tsx` — `ApiResponse` was missing `errors?: { source: string; error: string }[]` even though the API returns it (TS2551 on `res.errors`). Field added.
