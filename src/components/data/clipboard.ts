/**
 * Copy and paste between the sheet and other spreadsheets (Google Sheets, Excel). Both put tab-separated text
 * on the clipboard: tabs between cells, new lines between rows, and a cell that holds a tab, a new line or a
 * quote wrapped in double quotes (with inner quotes doubled).
 */

/** Cells of a pasted block, as text. A trailing new line (Excel adds one) does not make an extra row. */
export function parseClipboardText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let i = 0;
  const n = text.length;

  while (i < n) {
    const ch = text[i];
    if (ch === '"' && cell === "") {
      // A quoted cell: runs to the closing quote; "" inside is one quote.
      i += 1;
      let quoted = "";
      let closed = false;
      while (i < n) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            quoted += '"';
            i += 2;
            continue;
          }
          i += 1;
          closed = true;
          break;
        }
        quoted += text[i];
        i += 1;
      }
      // An unclosed quote is plain text that happened to start with a quote.
      cell = closed ? quoted : `"${quoted}`;
      // Anything between the closing quote and the next separator belongs to the cell.
      while (i < n && text[i] !== "\t" && text[i] !== "\n" && text[i] !== "\r") {
        cell += text[i];
        i += 1;
      }
      continue;
    }
    if (ch === "\t") {
      row.push(cell);
      cell = "";
      i += 1;
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i += ch === "\r" && text[i + 1] === "\n" ? 2 : 1;
      continue;
    }
    cell += ch;
    i += 1;
  }
  // The last row has no new line after it.
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function quoteIfNeeded(cell: string): string {
  return /[\t\n\r"]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
}

/** The text to put on the clipboard for a block of cells. */
export function toClipboardText(grid: readonly (readonly string[])[]): string {
  return grid.map((row) => row.map(quoteIfNeeded).join("\t")).join("\n");
}
