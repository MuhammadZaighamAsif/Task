/**
 * Typed errors for the data engine. Messages are written for non-technical
 * users and are safe to show as-is; routes map each class to an HTTP status.
 */

export type ImportErrorCode =
  | "unsupported_type"
  | "too_large"
  | "empty_file"
  | "no_header"
  | "too_many_columns"
  | "password_protected"
  | "corrupt_file"
  | "sheet_not_found"
  | "unreachable_link";

/** The uploaded file can't be turned into a dataset (HTTP 400 `invalid_file`). */
export class ImportError extends Error {
  readonly code: ImportErrorCode;
  constructor(code: ImportErrorCode, message: string) {
    super(message);
    this.name = "ImportError";
    this.code = code;
  }
}

/** A plan's rows-per-dataset limit would be exceeded (HTTP 402 `rows`). */
export class RowLimitError extends Error {
  /** Rows the dataset would have (or the file has) */
  readonly used: number;
  /** Rows the plan supports. */
  readonly max: number;
  constructor(used: number, max: number, message?: string) {
    super(message ?? `That would make ${used.toLocaleString("en-US")} rows; your plan supports ${max.toLocaleString("en-US")} per dataset.`);
    this.name = "RowLimitError";
    this.used = used;
    this.max = max;
  }
}

/** An action plan or query is not valid for this dataset (HTTP 400 `invalid_plan`). */
export class PlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanError";
  }
}

/** The action would not change anything (HTTP 400 `nothing_to_change`). */
export class NothingToChangeError extends Error {
  constructor(message = "Nothing needs to change: no rows match, or they already have those values.") {
    super(message);
    this.name = "NothingToChangeError";
  }
}

/** Dataset, row or change not found, or not owned by the caller (HTTP 404). */
export class NotFoundError extends Error {
  constructor(message = "We couldn't find that.") {
    super(message);
    this.name = "NotFoundError";
  }
}

/** The change was already undone (HTTP 409). */
export class AlreadyUndoneError extends Error {
  constructor(message = "That change has already been undone.") {
    super(message);
    this.name = "AlreadyUndoneError";
  }
}

/** The change can't be undone, e.g. an import or an undo (HTTP 400 `not_undoable`). */
export class NotUndoableError extends Error {
  constructor(message = "That kind of change can't be undone.") {
    super(message);
    this.name = "NotUndoableError";
  }
}

/** The data changed after the preview was made, so confirming would not do what was shown (HTTP 409 `stale_preview`). */
export class StalePreviewError extends Error {
  constructor(message = "The data changed since this preview was made. Ask again to see the current changes.") {
    super(message);
    this.name = "StalePreviewError";
  }
}

/** A database call failed. The message is internal; routes return a generic one. */
export class StorageError extends Error {
  /** How many changes were already written before the failure (partial writes). */
  readonly partial: boolean;
  constructor(message: string, partial = false) {
    super(message);
    this.name = "StorageError";
    this.partial = partial;
  }
}
