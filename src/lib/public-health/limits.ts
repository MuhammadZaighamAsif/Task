/** Limits of the anonymous health check. Shared by the route, the analyser and the uploader. */
export const PUBLIC_MAX_FILE_BYTES = 2 * 1024 * 1024;
/** Only this many data rows are analysed; the page says so when a file is longer. */
export const PUBLIC_MAX_ROWS = 2_000;
/** Allowed multipart framing on top of the file (field headers, boundary). */
export const PUBLIC_BODY_OVERHEAD_BYTES = 64 * 1024;
/** Give up on a parse that takes longer than this. */
export const PUBLIC_PARSE_TIMEOUT_MS = 12_000;
/** An .xlsx that would expand to more than this is refused (zip bomb guard). */
export const PUBLIC_MAX_UNZIPPED_BYTES = 40 * 1024 * 1024;

export const PUBLIC_RATE_LIMIT = { limit: 10, windowMs: 60 * 60 * 1000 } as const;
