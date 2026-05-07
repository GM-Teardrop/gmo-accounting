"use client";

import ExcelJS from "exceljs";

export type ExcelCell = string | number | boolean | Date | null | undefined;

export interface ExcelColumnStyle {
  font?: { color?: string; bold?: boolean };
}

export interface ExcelSheet {
  name: string;
  rows: ExcelCell[][];
  columnWidths?: number[];
  // First row is rendered bold (header)
  hasHeader?: boolean;
  // 0-indexed row numbers (matching the rows array) to render bold
  boldRows?: number[];
  // 0-indexed rows to render with bold + light yellow fill (totals/subtotals)
  highlightRows?: number[];
  // 0-indexed rows to draw a thin gray bottom border under (section dividers)
  borderBottomRows?: number[];
  // 0-indexed rows to draw a "double" bottom border under (subtotals / per-section totals)
  doubleBorderBottomRows?: number[];
  // 0-indexed rows → ARGB hex (e.g. "FFEFEFEF") for a custom row fill
  fillRows?: Record<number, string>;
  // 0-indexed rows → ARGB hex font color
  fontColorRows?: Record<number, string>;
  // Per-cell font color override: rowIdx → colIdx → ARGB. Applied after
  // fontColorRows / columnStyles, before highlightRows. Use this when a single
  // cell needs its own color (e.g. amber amount with a non-amber label).
  cellFontColors?: Record<number, Record<number, string>>;
  // Per-column (0-indexed) styling, applied to every data row (excludes header when hasHeader)
  columnStyles?: Record<number, ExcelColumnStyle>;
}

const HIGHLIGHT_ARGB = "FFFFE699";   // light yellow
const BORDER_ARGB = "FF999999";      // mid gray
const HEADER_FILL_ARGB = "FFD9D9D9"; // light gray header background

const EXCEL_SHEET_NAME_LIMIT = 31;

function safeSheetName(name: string, taken: Set<string>): string {
  // Excel forbids: \ / ? * [ ] :
  let cleaned = name.replace(/[\\/?*[\]:]/g, "-").slice(0, EXCEL_SHEET_NAME_LIMIT);
  let unique = cleaned;
  let i = 2;
  while (taken.has(unique)) {
    const suffix = ` (${i++})`;
    unique = cleaned.slice(0, EXCEL_SHEET_NAME_LIMIT - suffix.length) + suffix;
  }
  taken.add(unique);
  return unique;
}

export async function exportToExcel(filename: string, sheets: ExcelSheet[]): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();

  const taken = new Set<string>();
  for (const sheet of sheets) {
    const ws = wb.addWorksheet(safeSheetName(sheet.name, taken));
    for (const row of sheet.rows) {
      ws.addRow(row);
    }
    if (sheet.hasHeader && sheet.rows.length > 0) {
      const headerRow = ws.getRow(1);
      headerRow.font = { bold: true };
      headerRow.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL_ARGB } };
      });
    }
    if (sheet.columnWidths) {
      ws.columns = sheet.columnWidths.map((w) => ({ width: w }));
    }

    // Per-column styling — applied to every data row (skip header if present)
    const headerOffset = sheet.hasHeader ? 1 : 0;
    if (sheet.columnStyles) {
      for (const [colIdxStr, style] of Object.entries(sheet.columnStyles)) {
        const colIdx = Number(colIdxStr);
        for (let i = headerOffset; i < sheet.rows.length; i++) {
          const cell = ws.getRow(i + 1).getCell(colIdx + 1);
          if (style.font) {
            cell.font = {
              ...(cell.font ?? {}),
              ...(style.font.color ? { color: { argb: style.font.color } } : {}),
              ...(style.font.bold !== undefined ? { bold: style.font.bold } : {}),
            };
          }
        }
      }
    }

    // Per-row bold — merge into each cell so per-column font colors survive
    for (const r of sheet.boldRows ?? []) {
      const row = ws.getRow(r + 1);
      row.eachCell((cell) => {
        cell.font = { ...(cell.font ?? {}), bold: true };
      });
    }

    // Per-row custom font color
    if (sheet.fontColorRows) {
      for (const [rStr, argb] of Object.entries(sheet.fontColorRows)) {
        const row = ws.getRow(Number(rStr) + 1);
        row.eachCell((cell) => {
          cell.font = { ...(cell.font ?? {}), color: { argb } };
        });
      }
    }

    // Per-row custom fill
    if (sheet.fillRows) {
      for (const [rStr, argb] of Object.entries(sheet.fillRows)) {
        const row = ws.getRow(Number(rStr) + 1);
        row.eachCell((cell) => {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb } };
        });
      }
    }

    // Per-cell font color override (single-cell precision; runs before highlight)
    if (sheet.cellFontColors) {
      for (const [rStr, cols] of Object.entries(sheet.cellFontColors)) {
        const row = ws.getRow(Number(rStr) + 1);
        for (const [cStr, argb] of Object.entries(cols)) {
          const cell = row.getCell(Number(cStr) + 1);
          cell.font = { ...(cell.font ?? {}), color: { argb } };
        }
      }
    }

    // Highlight rows — bold + light yellow fill (merge per cell so per-column colors survive)
    for (const r of sheet.highlightRows ?? []) {
      const row = ws.getRow(r + 1);
      row.eachCell((cell) => {
        cell.font = { ...(cell.font ?? {}), bold: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HIGHLIGHT_ARGB } };
      });
    }

    // Bottom border (section divider)
    for (const r of sheet.borderBottomRows ?? []) {
      const row = ws.getRow(r + 1);
      row.eachCell((cell) => {
        cell.border = {
          ...(cell.border ?? {}),
          bottom: { style: "thin", color: { argb: BORDER_ARGB } },
        };
      });
    }

    // Double bottom border (subtotal / per-section total)
    for (const r of sheet.doubleBorderBottomRows ?? []) {
      const row = ws.getRow(r + 1);
      row.eachCell((cell) => {
        cell.border = {
          ...(cell.border ?? {}),
          bottom: { style: "double", color: { argb: BORDER_ARGB } },
        };
      });
    }
  }

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function dateRangeSlug(from: string, to: string): string {
  return `${from}_to_${to}`;
}
