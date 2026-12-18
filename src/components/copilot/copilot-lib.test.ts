import { describe, expect, it } from "vitest";
import type { ActionPreview, Column } from "@/lib/data/types";
import { isActionPreview, isQueryResult, parseReply } from "./api";
import { applyVerb, buildDiffTable } from "./diff";
import { formatCell, rowsLabel } from "./format";
import { parseStoredMessages, serializeMessages, type CopilotMessage } from "./storage";
import { GENERAL_SUGGESTIONS, buildCompareSuggestions, buildSuggestions } from "./suggestions";

const columns: Column[] = [
  { key: "name", label: "Customer", type: "text" },
  { key: "email", label: "Email", type: "email" },
  { key: "amount", label: "Amount", type: "currency" },
  { key: "status", label: "Status", type: "text" },
];

const where = { filters: [], match: "all" as const };

describe("buildSuggestions", () => {
  it("builds chips from the column labels", () => {
    const chips = buildSuggestions(columns);
    expect(chips).toHaveLength(4);
    expect(chips[0].label).toContain("Status");
    expect(chips[1].label).toContain("Amount");
    expect(chips[2].label).toContain("Email");
    expect(chips[3].send).toBe(false);
  });
  it("still works with no columns", () => {
    expect(buildSuggestions([]).length).toBeGreaterThan(0);
    expect(GENERAL_SUGGESTIONS.length).toBeGreaterThan(0);
  });
});

describe("formatCell", () => {
  it("formats by type", () => {
    expect(formatCell(1234.5, "currency")).toBe("1,234.50");
    expect(formatCell("2026-03-05", "date")).toBe("Mar 5, 2026");
    expect(formatCell(true, "boolean")).toBe("Yes");
    expect(formatCell(null, "text")).toBe("—");
    expect(formatCell("x", "text")).toBe("x");
    expect(rowsLabel(1)).toBe("1 row");
    expect(rowsLabel(12)).toBe("12 rows");
  });
});

describe("buildDiffTable", () => {
  it("shows the identity column plus changed columns for updates", () => {
    const preview: ActionPreview = {
      plan: { kind: "update", where, set: { status: "Paid" } },
      summary: "x",
      affected: 1,
      truncated: false,
      changes: [{ rowId: "r1", before: { name: "A", status: "Unpaid" }, after: { name: "A", status: "Paid" } }],
    };
    const table = buildDiffTable(preview, columns);
    expect(table.columns.map((c) => c.key)).toEqual(["name", "status"]);
    expect(table.rows[0].cells.map((c) => c.changed)).toEqual([false, true]);
    expect(table.rows[0].cells[1]).toMatchObject({ before: "Unpaid", after: "Paid" });
  });

  it("lays out inserts and deletes", () => {
    const insert = buildDiffTable(
      {
        plan: { kind: "insert", rows: [] },
        summary: "",
        affected: 1,
        truncated: false,
        changes: [{ rowId: null, before: null, after: { name: "B", amount: 5 } }],
      },
      columns,
    );
    expect(insert.kind).toBe("insert");
    expect(insert.columns.map((c) => c.key)).toEqual(["name", "amount"]);
    const del = buildDiffTable(
      {
        plan: { kind: "delete", where },
        summary: "",
        affected: 1,
        truncated: false,
        changes: [{ rowId: "r1", before: { name: "A" }, after: null }],
      },
      columns,
    );
    expect(del.rows[0].cells[0]).toMatchObject({ before: "A", after: null });
    expect(applyVerb("insert")).toBe("added");
    expect(applyVerb("delete")).toBe("deleted");
    expect(applyVerb("update")).toBe("updated");
  });
});

describe("response guards", () => {
  it("accepts well-formed results and previews only", () => {
    expect(isQueryResult({ kind: "value", label: "x", value: 3 })).toBe(true);
    expect(isQueryResult({ kind: "rows", total: 1, columns: [], rows: [{ data: {} }] })).toBe(true);
    expect(isQueryResult({ kind: "rows", total: 1, columns: [], rows: [null] })).toBe(false);
    expect(isQueryResult({ kind: "nope" })).toBe(false);
    expect(isActionPreview({ plan: { kind: "delete" }, summary: "s", affected: 1, truncated: false, changes: [] })).toBe(true);
    expect(isActionPreview({ summary: "s" })).toBe(false);
  });

  it("parses replies", () => {
    expect(parseReply({ reply: "hi", usage: { used: 1, max: 15 } })).toEqual({
      reply: "hi",
      result: undefined,
      preview: undefined,
      usage: { used: 1, max: 15 },
    });
    expect(parseReply({ reply: " " })).toBeNull();
    expect(parseReply(null)).toBeNull();
  });
});

describe("stored conversations", () => {
  const preview: ActionPreview = {
    plan: { kind: "delete", where },
    summary: "s",
    affected: 1,
    truncated: false,
    changes: [],
  };

  it("retires pending previews and restarts in-flight undo on load", () => {
    const messages: CopilotMessage[] = [
      { id: "1", role: "user", content: "delete" },
      { id: "2", role: "assistant", content: "ok", preview, previewState: "pending" },
      { id: "3", role: "assistant", content: "ok", preview, previewState: "applied" },
      { id: "4", role: "assistant", content: "Done", undo: { changeId: "c", state: "undoing" } },
    ];
    const loaded = parseStoredMessages(serializeMessages(messages));
    expect(loaded.map((m) => m.previewState)).toEqual([undefined, "stale", "applied", undefined]);
    expect(loaded[3].undo?.state).toBe("available");
  });

  it("ignores garbage", () => {
    expect(parseStoredMessages("{")).toEqual([]);
    expect(parseStoredMessages(JSON.stringify([{ id: 1 }, null]))).toEqual([]);
    expect(parseStoredMessages(null)).toEqual([]);
  });

  it("trims long row lists when saving", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, position: i, data: {}, updatedAt: "" }));
    const raw = serializeMessages([
      { id: "1", role: "assistant", content: "x", result: { kind: "rows", total: 30, rows, columns: [] } },
    ]);
    const loaded = parseStoredMessages(raw);
    const result = loaded[0].result;
    expect(result?.kind === "rows" && result.rows.length).toBe(10);
    expect(result?.kind === "rows" && result.total).toBe(30);
  });
});

describe("multi-part messages", () => {
  const groups = { kind: "groups" as const, label: "Number of rows by Status", groups: [{ key: "Paid", value: 2 }, { key: "Unpaid", value: 1 }], fn: "count" as const };
  const value = { kind: "value" as const, label: "Total Amount", value: 10 };
  const compare = {
    kind: "compare" as const,
    mode: "missing_in_other" as const,
    label: "1 of 3 rows in A have no match in B.",
    total: 1,
    considered: 3,
    emptyKeys: 0,
    rows: [],
    columns,
    values: [],
  };

  it("reads parts from a response and ignores a malformed list", () => {
    const reply = parseReply({ reply: "Here are your 2 answers.", parts: [{ text: "a", result: groups }, { text: "b", result: value }], usage: { used: 1, max: 5 } });
    expect(reply?.parts).toHaveLength(2);
    expect(reply?.result).toBeUndefined();
    expect(parseReply({ reply: "x", parts: [{ text: "a", result: { kind: "nope" } }] })?.parts).toBeUndefined();
    expect(parseReply({ reply: "x", parts: [] })?.parts).toBeUndefined();
  });

  it("recognises comparison results", () => {
    expect(isQueryResult(compare)).toBe(true);
    expect(isQueryResult({ ...compare, values: "x" })).toBe(false);
  });

  it("round-trips parts through storage and keeps old messages readable", () => {
    const message: CopilotMessage = { id: "m1", role: "assistant", content: "Two answers", parts: [{ text: "a", result: groups }, { text: "b", result: compare }] };
    const old: CopilotMessage = { id: "m0", role: "assistant", content: "Old", result: value };
    const back = parseStoredMessages(serializeMessages([old, message]));
    expect(back[0]).toEqual(old);
    expect(back[1].parts).toHaveLength(2);
  });

  it("cuts long row lists inside parts like single results", () => {
    const rows = Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, position: i, updatedAt: "", data: {} }));
    const message: CopilotMessage = {
      id: "m",
      role: "assistant",
      content: "x",
      parts: [{ text: "a", result: { ...compare, rows, total: 30 } }],
    };
    const back = parseStoredMessages(serializeMessages([message]))[0].parts?.[0].result;
    expect(back?.kind === "compare" && back.rows).toHaveLength(10);
    expect(back?.kind === "compare" && back.total).toBe(30);
  });

  it("drops a stored parts list with a bad item", () => {
    const raw = JSON.stringify([{ id: "m", role: "assistant", content: "x", parts: [{ text: "a" }] }]);
    expect(parseStoredMessages(raw)[0].parts).toBeUndefined();
  });
});

describe("compare suggestions", () => {
  const other = { name: "Invoices", columns: [{ key: "mail", label: "email", type: "email" as const }] };

  it("names the sheet and the shared column, and sends right away", () => {
    const chips = buildCompareSuggestions(columns, [other]);
    expect(chips).toHaveLength(3);
    expect(chips[0].text).toContain('"Invoices" by Email');
    expect(chips.every((c) => c.send)).toBe(true);
  });

  it("lets the person finish the sentence when no column is shared", () => {
    const chips = buildCompareSuggestions(columns, [{ name: "Stock", columns: [{ key: "sku", label: "SKU", type: "text" }] }]);
    expect(chips.every((c) => !c.send)).toBe(true);
    expect(chips[0].text).not.toContain(" by ");
  });

  it("puts them first in the starter ideas only when another sheet is picked", () => {
    expect(buildSuggestions(columns, [other])[0].label).toContain("Invoices");
    expect(buildSuggestions(columns, [other])).toHaveLength(4);
    expect(buildSuggestions(columns)[0].label).toContain("Status");
    expect(buildCompareSuggestions(columns, [])).toEqual([]);
  });
});
