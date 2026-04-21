"use client";

import ExcelJS from "exceljs";

export type ExcelCell = string | number | boolean | Date | null | undefined;

export interface ExcelSheet {
  name: string;
  rows: ExcelCell[][];
  columnWidths?: number[];
  // First row is rendered bold (header)
  hasHeader?: boolean;
}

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
      ws.getRow(1).font = { bold: true };
    }
    if (sheet.columnWidths) {
      ws.columns = sheet.columnWidths.map((w) => ({ width: w }));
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
