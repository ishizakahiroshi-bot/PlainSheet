import type { CellValue, Range } from "../types/sheet";
import { parseCsv, serializeCsv } from "./csv";

export function rangeTsv(
  rows: readonly (readonly CellValue[])[],
  range: Range,
  rowIndexes?: readonly number[],
): string {
  if (range === null) {
    return "";
  }

  const normalized = normalizeRange(range);
  const selected: CellValue[][] = [];
  for (const rowIndex of rowIndexes ?? rowsInRange(normalized)) {
    const row: CellValue[] = [];
    for (let colIndex = normalized.startCol; colIndex <= normalized.endCol; colIndex += 1) {
      row.push(rows[rowIndex]?.[colIndex] ?? "");
    }
    selected.push(row);
  }

  return serializeCsv(selected, "\t", "LF");
}

export function rowsInRange(range: Exclude<Range, null>, visibleRows?: readonly number[] | null): number[] {
  const { startRow, endRow } = normalizeRange(range);
  return visibleRows
    ? visibleRows.filter((row) => startRow <= row && row <= endRow)
    : Array.from({ length: endRow - startRow + 1 }, (_, offset) => startRow + offset);
}

export function pasteTargetRows(
  startRow: number,
  count: number,
  visibleRows?: readonly number[] | null,
): number[] {
  if (!visibleRows) {
    return Array.from({ length: count }, (_, offset) => startRow + offset);
  }
  const index = visibleRows.indexOf(startRow);
  return index === -1 ? [] : visibleRows.slice(index, index + count);
}

export function parseClipboardText(text: string): CellValue[][] {
  if (text.length === 0) {
    return [[]];
  }

  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const withoutTrailingNewline = normalized.endsWith("\n") ? normalized.slice(0, -1) : normalized;
  // A single line without tabs is ambiguous: its commas are likely data, not
  // column breaks. Keep it as one cell. Tab-separated text (Excel/Sheets) and
  // any multi-line text still parse as a grid.
  if (!withoutTrailingNewline.includes("\t") && !withoutTrailingNewline.includes("\n")) {
    return [[withoutTrailingNewline]];
  }
  const delimiter = withoutTrailingNewline.includes("\t") ? "\t" : ",";
  return parseCsv(withoutTrailingNewline, delimiter);
}

export function normalizeRange(range: Exclude<Range, null>): Exclude<Range, null> {
  return {
    startRow: Math.min(range.startRow, range.endRow),
    startCol: Math.min(range.startCol, range.endCol),
    endRow: Math.max(range.startRow, range.endRow),
    endCol: Math.max(range.startCol, range.endCol),
  };
}
