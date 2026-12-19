import { describe, expect, it } from "vitest";
import { EMPTY_DRAFTS, draftCellKeys, draftCount, dropColumn, dropRows, stageDraft, undoDraft } from "./draft-edits";

describe("draft edits", () => {
  it("stages a change and counts it", () => {
    const s = stageDraft(EMPTY_DRAFTS, "r1", "name", "Ali", "Sara");
    expect(s.drafts).toEqual({ r1: { name: "Sara" } });
    expect(draftCount(s)).toBe(1);
    expect(draftCellKeys(s).has("r1:name")).toBe(true);
  });

  it("ignores an edit that changes nothing", () => {
    expect(stageDraft(EMPTY_DRAFTS, "r1", "name", "Ali", "Ali")).toBe(EMPTY_DRAFTS);
    expect(stageDraft(EMPTY_DRAFTS, "r1", "name", null, null)).toBe(EMPTY_DRAFTS);
  });

  it("drops the draft when the saved value is typed back", () => {
    const a = stageDraft(EMPTY_DRAFTS, "r1", "name", "Ali", "Sara");
    const b = stageDraft(a, "r1", "name", "Ali", "Ali");
    expect(draftCount(b)).toBe(0);
  });

  it("undoes edits one at a time, in reverse", () => {
    let s = stageDraft(EMPTY_DRAFTS, "r1", "name", "Ali", "Sara");
    s = stageDraft(s, "r1", "name", "Ali", "Zed");
    s = stageDraft(s, "r2", "qty", 1, 2);
    s = undoDraft(s);
    expect(s.drafts).toEqual({ r1: { name: "Zed" } });
    s = undoDraft(s);
    expect(s.drafts).toEqual({ r1: { name: "Sara" } });
    s = undoDraft(s);
    expect(draftCount(s)).toBe(0);
    expect(undoDraft(s)).toBe(s);
  });

  it("forgets rows and columns", () => {
    let s = stageDraft(EMPTY_DRAFTS, "r1", "name", "Ali", "Sara");
    s = stageDraft(s, "r1", "qty", 1, 2);
    s = stageDraft(s, "r2", "qty", 1, 3);
    expect(draftCount(dropColumn(s, "qty"))).toBe(1);
    expect(dropRows(s, ["r1"]).drafts).toEqual({ r2: { qty: 3 } });
    expect(dropRows(s, ["r1"]).stack.every((e) => e.rowId === "r2")).toBe(true);
  });
});
