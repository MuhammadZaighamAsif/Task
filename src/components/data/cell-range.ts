/** A rectangle of cells in the table, by position (row and column index), inclusive on all sides. */
export type CellPos = { row: number; col: number };
export type CellRange = { r1: number; c1: number; r2: number; c2: number };

/** The rectangle between two corners, whichever way it was dragged. */
export function makeRange(a: CellPos, b: CellPos): CellRange {
  return { r1: Math.min(a.row, b.row), c1: Math.min(a.col, b.col), r2: Math.max(a.row, b.row), c2: Math.max(a.col, b.col) };
}

export function inRange(range: CellRange, row: number, col: number): boolean {
  return row >= range.r1 && row <= range.r2 && col >= range.c1 && col <= range.c2;
}

export function isSingleCell(range: CellRange): boolean {
  return range.r1 === range.r2 && range.c1 === range.c2;
}

export function rangeCellCount(range: CellRange): number {
  return (range.r2 - range.r1 + 1) * (range.c2 - range.c1 + 1);
}

/** Keep a range inside the table (rows 0..maxRow, columns 0..maxCol). */
export function clampRange(range: CellRange, maxRow: number, maxCol: number): CellRange {
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
  return { r1: clamp(range.r1, maxRow), c1: clamp(range.c1, maxCol), r2: clamp(range.r2, maxRow), c2: clamp(range.c2, maxCol) };
}
