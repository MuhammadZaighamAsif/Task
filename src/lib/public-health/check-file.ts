import { PUBLIC_MAX_FILE_BYTES } from "./limits";

/** Friendly problem with a chosen file, or null when it can be sent. Mirrors the server's checks. */
export function checkPublicFile(file: { name: string; size: number }): string | null {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xls")) {
    return "Old .xls files aren't supported. In Excel choose Save As, then Excel Workbook (.xlsx).";
  }
  if (!name.endsWith(".xlsx") && !name.endsWith(".csv")) {
    return "Please choose an Excel (.xlsx) or CSV (.csv) file.";
  }
  if (file.size === 0) return "That file is empty. Choose a file that has your data in it.";
  if (file.size > PUBLIC_MAX_FILE_BYTES) {
    return "That file is larger than 2 MB. Export a smaller part of it, or create a free account to upload bigger files.";
  }
  return null;
}
