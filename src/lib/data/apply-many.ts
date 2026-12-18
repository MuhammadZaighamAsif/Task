/**
 * "Fix all": apply several confirmed plans one after another. The pure parts
 * (input schema, the sequential runner, the plain-language summary) live here so
 * they can be tested without a database; the route supplies `applyOne`
 * (the normal `applyAction`, so every plan is validated again, logged and undoable).
 */
import { z } from "zod";
import { NothingToChangeError, NotFoundError, PlanError, RowLimitError } from "./errors";

/** Most plans one request may carry. Also the most fixes the "Fix all" dialog lists. */
export const MAX_PLANS = 20;

/**
 * Only the shape is checked here (an object with a known `kind`); the engine
 * validates each plan against the dataset's columns when it is applied.
 */
export const applyManyBodySchema = z.object({
  plans: z.array(z.looseObject({ kind: z.enum(["update", "insert", "delete"]) })).min(1).max(MAX_PLANS),
});

export type ApplyOutcome = { changeId: string; affected: number };

export type ApplyFailure = { index: number; message: string };

export type ApplyManyResult = {
  /** Change ids in the order they were applied; each can be undone on its own. */
  changeIds: string[];
  /** Plans that changed data. */
  applied: number;
  /** Rows changed across all applied plans. */
  affected: number;
  /** Plans that had nothing left to do, e.g. an earlier fix already dealt with those rows. */
  skipped: number;
  total: number;
  failure: ApplyFailure | null;
  summary: string;
};

export type ErrorClass = {
  /** Benign: count it as skipped and carry on. */
  skip: boolean;
  /** Safe to show to the user. */
  message: string;
  /** An error we do not recognise: the caller should log it. */
  unexpected: boolean;
};

const GENERIC = "Something went wrong on our side. Please try again.";

export function classifyApplyError(error: unknown): ErrorClass {
  if (error instanceof NothingToChangeError) return { skip: true, message: error.message, unexpected: false };
  if (error instanceof PlanError || error instanceof NotFoundError || error instanceof RowLimitError) {
    return { skip: false, message: error.message, unexpected: false };
  }
  return { skip: false, message: GENERIC, unexpected: true };
}

function count(n: number, singular: string, plural = `${singular}s`): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? singular : plural}`;
}

export function summarizeApplyMany(r: Pick<ApplyManyResult, "applied" | "affected" | "skipped" | "total" | "failure">): string {
  const skipped = r.skipped > 0 ? ` ${count(r.skipped, "fix", "fixes")} had nothing left to do.` : "";
  if (r.failure) {
    const start =
      r.applied === 0
        ? "No fixes were applied."
        : `Applied ${r.applied} of ${count(r.total, "fix", "fixes")} (${count(r.affected, "row")} changed), then stopped.`;
    const undo = r.applied > 0 ? " Applied fixes are saved and can be undone from History." : "";
    return `${start} ${r.failure.message}${undo}`.trim();
  }
  if (r.applied === 0) return `Nothing needed fixing.${skipped}`.trim();
  return `Applied ${count(r.applied, "fix", "fixes")} (${count(r.affected, "row")} changed).${skipped}`;
}

/**
 * Apply plans in order. Stops at the first real failure and reports what was
 * already applied (those changes stay logged and undoable). A plan with
 * nothing left to change is skipped, not a failure.
 */
export async function applyPlansSequentially(
  plans: readonly unknown[],
  applyOne: (plan: unknown, index: number) => Promise<ApplyOutcome>,
  onUnexpected?: (error: unknown) => void,
): Promise<ApplyManyResult> {
  const changeIds: string[] = [];
  let affected = 0;
  let skipped = 0;
  let failure: ApplyFailure | null = null;

  for (let index = 0; index < plans.length; index += 1) {
    try {
      const outcome = await applyOne(plans[index], index);
      changeIds.push(outcome.changeId);
      affected += outcome.affected;
    } catch (error) {
      const info = classifyApplyError(error);
      if (info.skip) {
        skipped += 1;
        continue;
      }
      if (info.unexpected) onUnexpected?.(error);
      failure = { index, message: info.message };
      break;
    }
  }

  const base = { changeIds, applied: changeIds.length, affected, skipped, total: plans.length, failure };
  return { ...base, summary: summarizeApplyMany(base) };
}
