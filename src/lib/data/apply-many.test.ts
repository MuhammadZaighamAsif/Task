import { describe, expect, it, vi } from "vitest";
import { applyManyBodySchema, applyPlansSequentially, classifyApplyError, MAX_PLANS, summarizeApplyMany } from "./apply-many";
import { NothingToChangeError, PlanError, StorageError } from "./errors";

const del = { kind: "delete", where: { filters: [], match: "all" } };

describe("applyManyBodySchema", () => {
  it("accepts 1 to 20 plans with a known kind", () => {
    expect(applyManyBodySchema.safeParse({ plans: [del] }).success).toBe(true);
    expect(applyManyBodySchema.safeParse({ plans: Array.from({ length: MAX_PLANS }, () => del) }).success).toBe(true);
  });

  it("rejects an empty list, too many plans and unknown kinds", () => {
    expect(applyManyBodySchema.safeParse({ plans: [] }).success).toBe(false);
    expect(applyManyBodySchema.safeParse({ plans: Array.from({ length: MAX_PLANS + 1 }, () => del) }).success).toBe(false);
    expect(applyManyBodySchema.safeParse({ plans: [{ kind: "drop_table" }] }).success).toBe(false);
    expect(applyManyBodySchema.safeParse({ plans: ["delete"] }).success).toBe(false);
    expect(applyManyBodySchema.safeParse({}).success).toBe(false);
  });

  it("keeps the plan's own fields for the engine to validate", () => {
    const parsed = applyManyBodySchema.parse({ plans: [del] });
    expect(parsed.plans[0]).toEqual(del);
  });
});

describe("applyPlansSequentially", () => {
  it("applies every plan in order and collects change ids", async () => {
    const seen: number[] = [];
    const result = await applyPlansSequentially([1, 2, 3], async (_plan, index) => {
      seen.push(index);
      return { changeId: `c${index}`, affected: 10 };
    });
    expect(seen).toEqual([0, 1, 2]);
    expect(result).toMatchObject({ changeIds: ["c0", "c1", "c2"], applied: 3, affected: 30, skipped: 0, failure: null });
    expect(result.summary).toBe("Applied 3 fixes (30 rows changed).");
  });

  it("stops at the first failure and reports what was already applied", async () => {
    const applyOne = vi.fn(async (_plan: unknown, index: number) => {
      if (index === 1) throw new PlanError("That column no longer exists.");
      return { changeId: `c${index}`, affected: 2 };
    });
    const result = await applyPlansSequentially([1, 2, 3], applyOne);
    expect(applyOne).toHaveBeenCalledTimes(2);
    expect(result.changeIds).toEqual(["c0"]);
    expect(result.failure).toEqual({ index: 1, message: "That column no longer exists." });
    expect(result.summary).toContain("Applied 1 of 3 fixes (2 rows changed), then stopped.");
    expect(result.summary).toContain("can be undone from History");
  });

  it("skips a plan with nothing left to change instead of failing", async () => {
    const result = await applyPlansSequentially([1, 2], async (_plan, index) => {
      if (index === 0) throw new NothingToChangeError();
      return { changeId: "c1", affected: 4 };
    });
    expect(result).toMatchObject({ applied: 1, skipped: 1, failure: null });
    expect(result.summary).toBe("Applied 1 fix (4 rows changed). 1 fix had nothing left to do.");
  });

  it("hides internal errors behind a friendly message and reports them for logging", async () => {
    const onUnexpected = vi.fn();
    const result = await applyPlansSequentially(
      [1],
      async () => {
        throw new StorageError("update rows: connection reset by peer 10.0.0.4");
      },
      onUnexpected,
    );
    expect(onUnexpected).toHaveBeenCalledOnce();
    expect(result.failure?.message).toBe("Something went wrong on our side. Please try again.");
    expect(result.summary).not.toContain("10.0.0.4");
    expect(result.summary.startsWith("No fixes were applied.")).toBe(true);
  });
});

describe("classifyApplyError / summarizeApplyMany", () => {
  it("treats only NothingToChange as skippable", () => {
    expect(classifyApplyError(new NothingToChangeError()).skip).toBe(true);
    expect(classifyApplyError(new PlanError("x"))).toMatchObject({ skip: false, unexpected: false });
    expect(classifyApplyError(new Error("db"))).toMatchObject({ skip: false, unexpected: true });
  });

  it("says so when nothing needed fixing", () => {
    expect(summarizeApplyMany({ applied: 0, affected: 0, skipped: 2, total: 2, failure: null })).toBe(
      "Nothing needed fixing. 2 fixes had nothing left to do.",
    );
  });
});
