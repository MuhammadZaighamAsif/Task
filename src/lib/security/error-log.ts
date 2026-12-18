/**
 * One structured JSON line per server error. Pure so it is unit tested; it is
 * called from `src/instrumentation.ts`.
 *
 * Deliberately logs only: route template, path without its query string, HTTP
 * method, route type, error digest, error name and a truncated message. Never
 * request bodies, headers, cookies, query strings or row data.
 */

export type RequestErrorInfo = {
  path: string;
  method: string;
};

export type RequestErrorContext = {
  routePath?: string;
  routeType?: string;
};

export type ErrorLogLine = {
  level: "error";
  event: "request_error";
  time: string;
  method: string;
  path: string;
  routePath: string | null;
  routeType: string | null;
  digest: string | null;
  errorName: string;
  errorMessage: string;
};

const MAX_MESSAGE_LENGTH = 300;

function digestOf(error: unknown): string | null {
  if (typeof error === "object" && error !== null && "digest" in error) {
    const digest = (error as { digest?: unknown }).digest;
    return typeof digest === "string" && digest ? digest : null;
  }
  return null;
}

export function formatRequestError(
  error: unknown,
  request: RequestErrorInfo,
  context: RequestErrorContext,
  now: Date = new Date(),
): ErrorLogLine {
  const isError = error instanceof Error;
  const message = isError ? error.message : typeof error === "string" ? error : "Unknown error";
  return {
    level: "error",
    event: "request_error",
    time: now.toISOString(),
    method: request.method,
    // The query string can hold personal data (emails, tokens): drop it.
    path: request.path.split("?")[0].split("#")[0],
    routePath: context.routePath ?? null,
    routeType: context.routeType ?? null,
    digest: digestOf(error),
    errorName: isError ? error.name : typeof error,
    errorMessage: message.length > MAX_MESSAGE_LENGTH ? `${message.slice(0, MAX_MESSAGE_LENGTH)}…` : message,
  };
}
