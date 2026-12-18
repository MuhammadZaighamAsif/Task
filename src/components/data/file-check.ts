export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = [".xlsx", ".csv"] as const;

/** A plain-language problem with a chosen file, or null when it looks fine to upload. */
export function checkFile(file: { name: string; size: number }): string | null {
  const lower = file.name.toLowerCase();
  if (!ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return "That file type isn't supported. Please upload an Excel (.xlsx) or CSV (.csv) file.";
  }
  if (file.size === 0) return "That file is empty. Please choose a file that has your data in it.";
  if (file.size > MAX_UPLOAD_BYTES) return "That file is larger than 5 MB. Try removing unused sheets or old rows and upload again.";
  return null;
}
