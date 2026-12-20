import { describeTabChange, parseTabChange, validateTabChange } from "@/lib/data/workbook";
import { describe, expect, it, vi } from "vitest";
import type { AiResult, AiTurn } from "@/lib/ai/gemini";
import type { ActionPlan, ActionPreview, Column, DataRow, QueryPlan, QueryResult } from "@/lib/data/types";
import {
  answerProblem,
  skippedNote,
  buildActionReply,
  buildCopyNotes,
  buildDataSystemPrompt,
  buildMultiReply,
  buildRetryTurns,
  capResult,
  COPILOT_LIMITS,
  describeQueryResult,
  isComparePlan,
  parseIntent,
  renderQueryReply,
  buildDescribeRowPrompt,
  isFaithfulDescription,
  resolveIntent,
  sampleRowLine,
} from "./data-copilot";

const columns: Column[] = [
  { key: "name", label: "Customer", type: "text" },
  { key: "amount", label: "Amount", type: "currency" },
  { key: "status", label: "Status", type: "text" },
];

function makeRows(count: number): DataRow[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `r${i}`,
    position: i,
    data: { name: `Customer ${i}`, amount: i * 10, status: i % 2 ? "Paid" : "Unpaid" },
    updatedAt: "2026-01-01T00:00:00Z",
  }));
}

describe("buildDataSystemPrompt", () => {
  const prompt = buildDataSystemPrompt({
    datasetName: "Invoices",
    columns,
    rowCount: 120,
    sampleRows: makeRows(40).map((r) => r.data),
    today: "2026-12-17",
  });

  it("lists columns, row count and today's date", () => {
    expect(prompt).toContain('key "amount", label "Amount", type currency');
    expect(prompt).toContain("120 rows");
    expect(prompt).toContain("2026-12-17");
  });

  it("sends at most the sample rows", () => {
    const lines = prompt.split("\n").filter((l) => l.startsWith('{"name":'));
    expect(lines).toHaveLength(COPILOT_LIMITS.sampleRows);
    expect(prompt).not.toContain("Customer 39");
  });

  it("describes the three intents", () => {
    expect(prompt).toContain('"type":"answer"');
    expect(prompt).toContain('"type":"query"');
    expect(prompt).toContain('"type":"action"');
  });

  it("handles an empty table", () => {
    const empty = buildDataSystemPrompt({ datasetName: "x", columns, rowCount: 0, sampleRows: [], today: "2026-01-01" });
    expect(empty).toContain("the table is empty");
  });
});

describe("sampleRowLine", () => {
  it("truncates long values and ignores unknown keys", () => {
    const line = sampleRowLine({ name: "x".repeat(500), amount: 5, status: null, secret: "hide" }, columns);
    const parsed = JSON.parse(line) as Record<string, unknown>;
    expect((parsed.name as string).length).toBe(COPILOT_LIMITS.sampleValueLength);
    expect(parsed.status).toBeNull();
    expect(parsed).not.toHaveProperty("secret");
  });
});

describe("parseIntent", () => {
  it("works out what the reply is when the model leaves out the type", () => {
    const change = { plan: { kind: "delete", where: { filters: [], match: "all" } }, text: "ok" };
    expect(parseIntent(JSON.stringify(change))).toMatchObject({ ok: true, intent: { type: "action" } });
    expect(parseIntent(JSON.stringify({ query: { filters: [], match: "all" }, text: "{total}" }))).toMatchObject({ ok: true, intent: { type: "query" } });
    const both = { queries: [], action: { plan: change.plan, text: "ok" }, more_changes: true };
    expect(parseIntent(JSON.stringify(both))).toMatchObject({ ok: true, intent: { type: "multi", moreChanges: true } });
    expect(parseIntent(JSON.stringify({ change: { op: "add", name: "Stock" }, text: "ok" }))).toMatchObject({ ok: true, intent: { type: "tab" } });
  });

  it("still refuses a reply that says nothing about what it is", () => {
    expect(parseIntent(JSON.stringify({ text: "hello" }))).toMatchObject({ ok: false });
    expect(parseIntent(JSON.stringify({ type: "dance", text: "hello" }))).toMatchObject({ ok: false });
  });

  it("parses an answer", () => {
    expect(parseIntent('{"type":"answer","text":" Hello "}')).toEqual({ ok: true, intent: { type: "answer", text: "Hello" } });
  });

  it("parses a query and an action, even inside code fences", () => {
    const q = parseIntent('```json\n{"type":"query","query":{"filters":[],"match":"all"},"text":"There are {total}."}\n```');
    expect(q.ok && q.intent.type).toBe("query");
    const a = parseIntent('{"type":"action","plan":{"kind":"delete","where":{"filters":[],"match":"all"}},"text":"ok"}');
    expect(a.ok && a.intent.type).toBe("action");
  });

  it("rejects bad input without throwing", () => {
    expect(parseIntent("not json").ok).toBe(false);
    expect(parseIntent("[1]").ok).toBe(false);
    expect(parseIntent('{"type":"nope"}').ok).toBe(false);
    expect(parseIntent('{"type":"answer"}').ok).toBe(false);
    expect(parseIntent('{"type":"query","text":"x"}').ok).toBe(false);
    expect(parseIntent('{"type":"action","text":"x"}').ok).toBe(false);
  });
});

describe("resolveIntent", () => {
  const turns: AiTurn[] = [{ role: "user", text: "how many unpaid?" }];
  const okQuery = (plan: unknown) => ({ ok: true as const, plan: plan as QueryPlan });
  const okPlan = (plan: unknown) => ({ ok: true as const, plan: plan as ActionPlan });
  const queryJson = JSON.stringify({ type: "query", query: { filters: [], match: "all" }, text: "{total} found" });

  it("returns a valid intent on the first try", async () => {
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text: queryJson }));
    const out = await resolveIntent({ turns, ask, validateQuery: okQuery, validatePlan: okPlan });
    expect(out.ok && out.intent.type).toBe("query");
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("retries once with the validation error, then succeeds", async () => {
    const ask = vi
      .fn<(t: AiTurn[]) => Promise<AiResult>>()
      .mockResolvedValueOnce({ ok: true, text: queryJson })
      .mockResolvedValueOnce({ ok: true, text: queryJson });
    let calls = 0;
    const validateQuery = (plan: unknown) =>
      ++calls === 1 ? { ok: false as const, error: 'Unknown column "foo".' } : okQuery(plan);
    const out = await resolveIntent({ turns, ask, validateQuery, validatePlan: okPlan });
    expect(out.ok).toBe(true);
    expect(ask).toHaveBeenCalledTimes(2);
    const retryTurns = ask.mock.calls[1][0];
    expect(retryTurns).toHaveLength(3);
    expect(retryTurns[2].text).toContain('Unknown column "foo".');
  });

  it("falls back to unmapped after the retry also fails", async () => {
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text: queryJson }));
    const out = await resolveIntent({
      turns,
      ask,
      validateQuery: () => ({ ok: false, error: "bad" }),
      validatePlan: okPlan,
    });
    expect(out).toEqual({ ok: false, reason: "unmapped", error: "bad" });
    expect(ask).toHaveBeenCalledTimes(COPILOT_LIMITS.maxAttempts);
  });

  it("recovers from invalid JSON on the first attempt", async () => {
    const ask = vi
      .fn<(t: AiTurn[]) => Promise<AiResult>>()
      .mockResolvedValueOnce({ ok: true, text: "oops" })
      .mockResolvedValueOnce({ ok: true, text: '{"type":"answer","text":"Hi"}' });
    const out = await resolveIntent({ turns, ask, validateQuery: okQuery, validatePlan: okPlan });
    expect(out.ok && out.intent).toEqual({ type: "answer", text: "Hi" });
  });

  it("reports AI failures without retrying", async () => {
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: false, kind: "overloaded", message: "x" }));
    const out = await resolveIntent({ turns, ask, validateQuery: okQuery, validatePlan: okPlan });
    expect(out).toEqual({ ok: false, reason: "ai", kind: "overloaded" });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("validates action plans", async () => {
    const ask = vi.fn(
      async (): Promise<AiResult> => ({
        ok: true,
        text: '{"type":"action","plan":{"kind":"delete","where":{"filters":[],"match":"all"}},"text":"Delete them"}',
      }),
    );
    const out = await resolveIntent({
      turns,
      ask,
      validateQuery: okQuery,
      validatePlan: () => ({ ok: false, error: "no" }),
    });
    expect(out.ok).toBe(false);
  });
});

describe("buildRetryTurns", () => {
  it("appends the model reply and the error as a user turn", () => {
    const out = buildRetryTurns([{ role: "user", text: "q" }], "bad", "Because.");
    expect(out.map((t) => t.role)).toEqual(["user", "model", "user"]);
    expect(out[2].text).toContain("Because.");
  });
});

describe("query replies", () => {
  const rows: QueryResult = { kind: "rows", total: 12, rows: makeRows(10), columns };
  const value: QueryResult = { kind: "value", label: "Total of Amount", value: 12345.678 };
  const groups: QueryResult = {
    kind: "groups",
    label: "Count by Status",
    groups: [
      { key: "Paid", value: 20 },
      { key: "Unpaid", value: 15 },
      { key: null, value: 2 },
    ],
  };

  it("describes results using only computed numbers", () => {
    expect(describeQueryResult(rows)).toBe("Found 12 rows. Showing the first 10.");
    expect(describeQueryResult({ ...rows, total: 1, rows: makeRows(1) })).toBe("Found 1 row.");
    expect(describeQueryResult({ ...rows, total: 0, rows: [] })).toBe("No rows match that.");
    expect(describeQueryResult(value)).toBe("Total of Amount: **12,345.68**");
    expect(describeQueryResult({ kind: "value", label: "Average", value: null })).toContain("nothing to calculate");
    expect(describeQueryResult(groups)).toBe("Count by Status: Paid 20, Unpaid 15, (empty) 2.");
  });

  it("mentions how many groups were left out", () => {
    const many: QueryResult = {
      kind: "groups",
      label: "Count by City",
      groups: Array.from({ length: 8 }, (_, i) => ({ key: `C${i}`, value: i + 1 })),
    };
    expect(describeQueryResult(many)).toContain("and 3 more groups");
  });

  it("fills placeholders from the result", () => {
    expect(renderQueryReply("There are {total} unpaid invoices.", rows)).toBe("There are 12 unpaid invoices.");
    expect(renderQueryReply("The total is {value}.", value)).toBe("The total is 12,345.68.");
  });

  it("ignores model text that contains its own digits", () => {
    expect(renderQueryReply("There are 99 unpaid invoices.", rows)).toBe(describeQueryResult(rows));
    expect(renderQueryReply("About 7 of {total}", rows)).toBe(describeQueryResult(rows));
  });

  it("falls back when a placeholder does not fit the result", () => {
    expect(renderQueryReply("The total is {value}.", rows)).toBe(describeQueryResult(rows));
    expect(renderQueryReply("Found {total}.", groups)).toBe(describeQueryResult(groups));
  });

  it("adds the computed numbers after a number-free intro", () => {
    // A sentence with no placeholder is not used: only the reply the system writes is shown.
    expect(renderQueryReply("Here are your overdue customers.", rows)).toBe(describeQueryResult(rows));
    expect(renderQueryReply("", rows)).toBe(describeQueryResult(rows));
  });

  it("does not repeat the row count when exactly one row is shown in full", () => {
    const one = { ...rows, total: 1, rows: makeRows(1) };
    expect(renderQueryReply("", one)).toBe("Found 1 row.");
    expect(renderQueryReply("Here is the row for that customer. Found {total} row.", one)).toBe("Here is the row for that customer.");
    expect(renderQueryReply("There are {total} unpaid invoices.", { ...one, total: 12, rows: makeRows(12) })).toBe("There are 12 unpaid invoices.");
  });
});

describe("capResult", () => {
  it("caps rows but keeps the total", () => {
    const big: QueryResult = { kind: "rows", total: 500, rows: makeRows(120), columns };
    const capped = capResult(big);
    expect(capped.kind === "rows" && capped.rows).toHaveLength(COPILOT_LIMITS.maxResultRows);
    expect(capped.kind === "rows" && capped.total).toBe(500);
  });

  it("leaves other results alone", () => {
    const v: QueryResult = { kind: "value", label: "x", value: 1 };
    expect(capResult(v)).toBe(v);
  });
});

describe("buildActionReply", () => {
  const plan: ActionPlan = { kind: "delete", where: { filters: [], match: "all" } };
  const preview = (affected: number, summary: string): ActionPreview => ({
    plan,
    summary,
    affected,
    changes: [],
    truncated: false,
  });

  it("uses the engine summary and asks for confirmation", () => {
    expect(buildActionReply(preview(12, 'Update 12 rows: set Status to "Overdue".'))).toBe(
      'Update 12 rows: set Status to "Overdue". Review the changes below. Nothing changes until you confirm.',
    );
  });

  it("says so when nothing matches", () => {
    expect(buildActionReply(preview(0, "Delete 0 rows"))).toBe("No rows match that, so nothing would change.");
  });
});

describe("multi-part requests", () => {
  const q = (n: number) => ({ query: { filters: [], match: "all" }, text: `Question ${n}` });
  const multi = (extra: Record<string, unknown>) => JSON.stringify({ type: "multi", queries: [q(1), q(2)], ...extra });

  it("parses several questions and one change", () => {
    const out = parseIntent(multi({ action: { plan: { kind: "delete", where: {} }, text: "Remove it" } }));
    expect(out.ok && out.intent.type === "multi" && out.intent.queries).toHaveLength(2);
    expect(out.ok && out.intent.type === "multi" && out.intent.action?.text).toBe("Remove it");
  });

  it("keeps only the first questions and counts the rest", () => {
    const out = parseIntent(JSON.stringify({ type: "multi", queries: [q(1), q(2), q(3), q(4), q(5)] }));
    expect(out.ok && out.intent.type === "multi" && [out.intent.queries.length, out.intent.dropped]).toEqual([3, 2]);
  });

  it("uses the first change of a list and flags that more were asked", () => {
    const action = { plan: { kind: "insert", rows: [{}] }, text: "a" };
    const out = parseIntent(multi({ action: [action, action] }));
    expect(out.ok && out.intent.type === "multi" && [!!out.intent.action, out.intent.moreChanges]).toEqual([true, true]);
    const flagged = parseIntent(multi({ action, more_changes: true }));
    expect(flagged.ok && flagged.intent.type === "multi" && flagged.intent.moreChanges).toBe(true);
  });

  it("rejects an empty multi and malformed items", () => {
    expect(parseIntent('{"type":"multi"}').ok).toBe(false);
    expect(parseIntent('{"type":"multi","queries":[{"text":"x"}]}').ok).toBe(false);
    expect(parseIntent('{"type":"multi","queries":"nope"}').ok).toBe(false);
    expect(parseIntent('{"type":"multi","queries":[],"action":{"text":"x"}}').ok).toBe(false);
  });

  it("still parses the single shapes of earlier versions", () => {
    expect(parseIntent('{"type":"query","query":{"filters":[]},"text":"x"}').ok).toBe(true);
    expect(parseIntent('{"type":"action","plan":{"kind":"delete"},"text":"x"}').ok).toBe(true);
  });

  const turns: AiTurn[] = [{ role: "user", text: "q" }];
  const okQuery = (plan: unknown) => ({ ok: true as const, plan: plan as QueryPlan });
  const okPlan = (plan: unknown) => ({ ok: true as const, plan: plan as ActionPlan });
  const body = multi({ action: { plan: { kind: "update", where: {}, set: {} }, text: "Mark paid" } });

  it("validates every part and returns the validated multi intent", async () => {
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text: body }));
    const out = await resolveIntent({ turns, ask, validateQuery: okQuery, validatePlan: okPlan });
    expect(out.ok && out.intent.type).toBe("multi");
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("retries once naming the failing question, then gives up as unmapped", async () => {
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text: body }));
    let seen = 0;
    const out = await resolveIntent({
      turns,
      ask,
      validateQuery: (plan) => (++seen % 2 === 0 ? { ok: false, error: "Unknown column." } : okQuery(plan)),
      validatePlan: okPlan,
    });
    expect(out).toEqual({ ok: false, reason: "unmapped", error: "Question 2: Unknown column." });
    expect(ask).toHaveBeenCalledTimes(COPILOT_LIMITS.maxAttempts);
    expect((ask.mock.calls[1] as unknown as [AiTurn[]])[0][2].text).toContain("Question 2: Unknown column.");
  });

  it("names the change when its plan is invalid", async () => {
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text: body }));
    const out = await resolveIntent({ turns, ask, validateQuery: okQuery, validatePlan: () => ({ ok: false, error: "No such column." }) });
    expect(!out.ok && out.reason === "unmapped" && out.error).toBe("The change: No such column.");
  });

  it("never runs anything the validators reject", async () => {
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text: body }));
    const out = await resolveIntent({ turns, ask, validateQuery: () => ({ ok: false, error: "no" }), validatePlan: okPlan });
    expect(out.ok).toBe(false);
  });
});

describe("compare intents", () => {
  const turns: AiTurn[] = [{ role: "user", text: "who is missing?" }];
  const okQuery = (plan: unknown) => ({ ok: true as const, plan: plan as QueryPlan });
  const okPlan = (plan: unknown) => ({ ok: true as const, plan: plan as ActionPlan });
  const compare = { kind: "compare", mode: "missing_in_other", column: "name", other: { datasetId: "x", column: "y" } };
  const text = JSON.stringify({ type: "query", query: compare, text: "Some are missing" });

  it("routes a compare plan to the compare validator", async () => {
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text }));
    const validateCompare = vi.fn((plan: unknown) => ({ ok: true as const, plan: plan as never }));
    const validateQuery = vi.fn(okQuery);
    const out = await resolveIntent({ turns, ask, validateQuery, validatePlan: okPlan, validateCompare });
    expect(out.ok && out.intent.type === "query" && isComparePlan(out.intent.query)).toBe(true);
    expect(validateCompare).toHaveBeenCalledTimes(1);
    expect(validateQuery).not.toHaveBeenCalled();
  });

  it("rejects a compare plan when no other sheet is selected", async () => {
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text }));
    const out = await resolveIntent({ turns, ask, validateQuery: okQuery, validatePlan: okPlan });
    expect(out.ok).toBe(false);
    expect(ask).toHaveBeenCalledTimes(COPILOT_LIMITS.maxAttempts);
  });

  it("accepts compare plans inside a multi reply", async () => {
    const multi = JSON.stringify({ type: "multi", queries: [{ query: compare, text: "a" }, { query: { filters: [] }, text: "b" }] });
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text: multi }));
    const out = await resolveIntent({
      turns,
      ask,
      validateQuery: okQuery,
      validatePlan: okPlan,
      validateCompare: (plan) => ({ ok: true, plan: plan as never }),
    });
    expect(out.ok && out.intent.type === "multi" && out.intent.queries.map((x) => isComparePlan(x.query))).toEqual([true, false]);
  });

  it("writes the sentence of a comparison in code, ignoring the model's text", () => {
    const result: QueryResult = {
      kind: "compare",
      mode: "missing_in_other",
      label: "12 of 88 rows in Customers have no match in Invoices (Email against Customer email).",
      total: 12,
      considered: 88,
      emptyKeys: 0,
      rows: [],
      columns,
      values: [],
    };
    expect(renderQueryReply("I found 99 of them", result)).toBe(result.label);
    expect(describeQueryResult(result)).toBe(result.label);
  });

  it("caps comparison rows like other results", () => {
    const result: QueryResult = { kind: "compare", mode: "in_both", label: "x", total: 80, considered: 80, emptyKeys: 0, rows: makeRows(80), columns, values: [] };
    const capped = capResult(result, 50);
    expect(capped.kind === "compare" && capped.rows).toHaveLength(50);
    expect(capped.kind === "compare" && capped.total).toBe(80);
  });
});

describe("prompt with several sheets", () => {
  const base = { datasetName: "Customers", columns, rowCount: 88, sampleRows: [], today: "2026-12-18" };
  const other = {
    id: "11111111-1111-4111-8111-111111111111",
    name: "Invoices",
    columns: [{ key: "inv", label: "Invoice", type: "text" as const }],
    rowCount: 40,
    sampleRows: makeRows(9).map((r) => ({ inv: String(r.data.name) })),
  };

  it("describes multi-part replies and the limits", () => {
    const prompt = buildDataSystemPrompt(base);
    expect(prompt).toContain('"type":"multi"');
    expect(prompt).toContain(`up to ${COPILOT_LIMITS.maxQuestions} questions and at most ONE change`);
    expect(prompt).toContain("more_changes");
    expect(prompt).toContain('"bucket"');
  });

  it("offers compare only when another sheet is selected", () => {
    expect(buildDataSystemPrompt(base)).not.toContain('"kind": "compare"');
    expect(buildDataSystemPrompt(base)).toContain("Also use another sheet");
    const prompt = buildDataSystemPrompt({ ...base, otherSheets: [other] });
    expect(prompt).toContain('"kind": "compare"');
    expect(prompt).toContain(other.id);
    expect(prompt).toContain('key "inv"');
    expect(prompt.split("\n").filter((l) => l.startsWith('{"inv":'))).toHaveLength(COPILOT_LIMITS.otherSampleRows);
  });
});

describe("prompt with the other tabs of a workbook", () => {
  const base = { datasetName: "Book - Customers", columns, rowCount: 88, sampleRows: [], today: "2026-12-18" };
  const tab = (n: number, sameWorkbook?: boolean) => ({
    id: `1111111${n}-1111-4111-8111-111111111111`,
    name: `Book - Tab ${n}`,
    columns: [{ key: "inv", label: "Invoice", type: "text" as const }],
    rowCount: 10,
    sampleRows: [{ inv: "A" }],
    ...(sameWorkbook ? { sameWorkbook } : {}),
  });

  it("marks the tabs and tells the model what it can and cannot do with them", () => {
    const prompt = buildDataSystemPrompt({ ...base, otherSheets: [tab(1, true), tab(2)] });
    expect(prompt.match(/a tab of the same workbook as the main table/g)).toHaveLength(1);
    expect(prompt).toContain("open that tab");
    expect(prompt).toContain('"kind": "compare"');
  });

  it("adds no workbook advice when no sheet is a tab", () => {
    expect(buildDataSystemPrompt({ ...base, otherSheets: [tab(1)] })).not.toContain("open that tab");
  });

  it("lists up to the cap of other sheets, so a workbook with many tabs is not cut at the picker's limit", () => {
    const many = Array.from({ length: COPILOT_LIMITS.maxOtherSheets + 2 }, (_, i) => tab(i + 1, true));
    const prompt = buildDataSystemPrompt({ ...base, otherSheets: many });
    expect(prompt.match(/^SHEET id /gm)).toHaveLength(COPILOT_LIMITS.maxOtherSheets);
    expect(COPILOT_LIMITS.maxOtherSheets).toBeGreaterThan(COPILOT_LIMITS.maxExtraSheets);
  });
});

describe("buildMultiReply", () => {
  const preview = { plan: { kind: "update" }, summary: "Update 1 row: set Status to Paid", affected: 1, changes: [], truncated: false } as unknown as ActionPreview;

  it("leads with the number of answers", () => {
    expect(buildMultiReply({ answered: 3, preview: null, dropped: 0, moreChanges: false })).toBe("Here are your 3 answers.");
    expect(buildMultiReply({ answered: 1, preview: null, dropped: 0, moreChanges: false })).toBe("Here is your answer.");
  });

  it("adds the change review and says the answers predate it", () => {
    const text = buildMultiReply({ answered: 2, preview, dropped: 0, moreChanges: false });
    expect(text).toContain("Here are your 2 answers.");
    expect(text).toContain("before the change");
    expect(text).toContain("Nothing changes until you confirm");
  });

  it("tells the user plainly what was left for later", () => {
    const text = buildMultiReply({ answered: 3, preview, dropped: 2, moreChanges: true });
    expect(text).toContain("left out the last 2. Ask them next.");
    expect(text).toContain("one change per message");
    expect(buildMultiReply({ answered: 3, preview: null, dropped: 1, moreChanges: false })).toContain("last one. Ask it next.");
  });

  it("works with only a change", () => {
    expect(buildMultiReply({ answered: 0, preview, dropped: 0, moreChanges: false })).toBe(buildActionReply(preview));
  });
});

describe("describing a single row", () => {
  const columns = [
    { key: "name", label: "Name", type: "text" },
    { key: "city", label: "City", type: "text" },
    { key: "amount", label: "Amount", type: "currency" },
    { key: "due", label: "Due date", type: "date" },
    { key: "status", label: "Status", type: "text" },
  ] as const;
  const row = { name: "Imran Butt", city: "Lahore", amount: 4500, due: "2027-01-07", status: "Paid" };

  it("sends only the one row, with labels, and marks empty values", () => {
    const { system, turns } = buildDescribeRowPrompt({ question: "Tell me about Imran Butt", datasetName: "Customers", columns, row: { ...row, city: null } });
    expect(turns).toHaveLength(1);
    expect(turns[0].text).toContain("- Name: Imran Butt");
    expect(turns[0].text).toContain("- City: (empty)");
    expect(system).toContain("Use ONLY the values given");
    expect(system).toContain("Never guess a person's gender");
  });

  it("shows amounts and dates the way people read them", () => {
    const { turns } = buildDescribeRowPrompt({ question: "About Imran", datasetName: "Customers", columns, row });
    expect(turns[0].text).toContain("- Amount: 4,500.00");
    expect(turns[0].text).toContain("- Due date: Jan 7, 2027");
  });

  it("accepts a description whose numbers all come from the row", () => {
    expect(isFaithfulDescription("Imran Butt is a customer in Lahore with a 4,500.00 invoice due Jan 7, 2027. It is paid.", row, columns)).toBe(true);
    expect(isFaithfulDescription("Imran Butt is in Lahore and has paid.", row, columns)).toBe(true);
  });

  it("rejects invented numbers and unusable lengths", () => {
    expect(isFaithfulDescription("Imran Butt owes 9,999 and is in Lahore.", row, columns)).toBe(false);
    expect(isFaithfulDescription("ok", row, columns)).toBe(false);
    expect(isFaithfulDescription("x".repeat(701), row, columns)).toBe(false);
  });
});

describe("rename and copy prompts", () => {
  const base = { datasetName: "Tasks", columns, rowCount: 3, sampleRows: [], today: "2026-12-19" };

  it("offers rename_column and tells the model never to add a column for a rename", () => {
    const prompt = buildDataSystemPrompt(base);
    expect(prompt).toContain('"kind": "rename_column"');
    expect(prompt).toContain("Never add a new column for a rename");
  });

  it("offers copy_rows only when another sheet is selected", () => {
    expect(buildDataSystemPrompt(base)).not.toContain("copy_rows");
    const withOther = buildDataSystemPrompt({
      ...base,
      otherSheets: [{ id: "11111111-1111-4111-8111-111111111111", name: "Customers", columns, rowCount: 9, sampleRows: [] }],
    });
    expect(withOther).toContain("copy_rows");
    expect(withOther).toContain("Never type the other sheet's rows yourself");
  });

  it("rejects a copy plan when no other sheet is selected", async () => {
    const reply = JSON.stringify({ type: "action", plan: { kind: "copy_rows", from: { datasetId: "x" }, mapping: [] }, text: "Copy." });
    const ask = vi.fn(async (): Promise<AiResult> => ({ ok: true, text: reply }));
    const out = await resolveIntent({
      turns: [{ role: "user", text: "add the customers" }],
      ask,
      validateQuery: () => ({ ok: false, error: "no" }),
      validatePlan: () => ({ ok: false, error: "no" }),
    });
    expect(out.ok).toBe(false);
    expect(ask).toHaveBeenCalledTimes(2);
  });
});

describe("buildCopyNotes", () => {
  const amount: Column = { key: "amount", label: "Amount", type: "currency" };
  it("names the columns that were not copied", () => {
    const text = buildCopyNotes({ sourceName: "Customers", matched: 5, copied: 5, leftOut: [amount], unconvertible: 0, maxRows: 200 });
    expect(text).toContain('"Amount"');
    expect(text).toContain("Add a column for it first");
  });
  it("is empty when everything came across", () => {
    expect(buildCopyNotes({ sourceName: "C", matched: 5, copied: 5, leftOut: [], unconvertible: 0, maxRows: 200 })).toBe("");
  });
  it("says when the row cap cut the copy short", () => {
    const text = buildCopyNotes({ sourceName: "C", matched: 500, copied: 200, leftOut: [], unconvertible: 2, maxRows: 200 });
    expect(text).toContain("first 200 of 500");
    expect(text).toContain("2 values");
  });
});

describe("claims the model could slip into a reply", () => {
  const value: QueryResult = { kind: "value", label: "Total Amount", value: 350.5 };

  it("drops a model sentence that has no placeholder or that spells out a number", () => {
    expect(renderQueryReply("Your biggest debtor is Acme Ltd and they must pay.", value)).toBe(describeQueryResult(value));
    expect(renderQueryReply("That is about three hundred fifty.", value)).toBe(describeQueryResult(value));
    expect(renderQueryReply("You are owed {value} in total.", value)).toBe("You are owed 350.5 in total.");
  });

  it("adds a sentence, written in code, about rows left out of a sum", () => {
    const withSkips: QueryResult = { kind: "value", label: "Total Amount", value: 350.5, skipped: 2 };
    expect(skippedNote(withSkips)).toBe("2 matching rows were left out because their values aren't numbers.");
    expect(renderQueryReply("You are owed {value}.", withSkips)).toContain("2 matching rows were left out");
    expect(skippedNote({ kind: "value", label: "x", value: 1, skipped: 1 })).toBe("1 matching row was left out because its value isn't a number.");
    expect(skippedNote(value)).toBe("");
  });

  it("refuses an answer that states a number nobody gave", () => {
    expect(answerProblem("You have 14 duplicate rows and total sales of 5,000.", "How many duplicates do I have?")).toContain("14");
    expect(answerProblem("Press the Health check button to see duplicates.", "duplicates?")).toBeNull();
    // Numbers the user wrote, list markers and the system's own limits are fine.
    expect(answerProblem("You asked about 2025. I can answer up to 3 questions at a time.", "What happened in 2025?")).toBeNull();
    expect(answerProblem("1. Open the table\n2. Press Health check", "how?")).toBeNull();
  });

  it("retries once when an answer states a number, then uses the corrected reply", async () => {
    const ask = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, text: JSON.stringify({ type: "answer", text: "You have 14 duplicates." }) })
      .mockResolvedValueOnce({ ok: true, text: JSON.stringify({ type: "answer", text: "Press the Health check button to find duplicates." }) });
    const resolved = await resolveIntent({
      turns: [{ role: "user", text: "Do I have duplicates?" }],
      ask,
      validateQuery: () => ({ ok: false, error: "no" }),
      validatePlan: () => ({ ok: false, error: "no" }),
    });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(resolved).toMatchObject({ ok: true, intent: { type: "answer", text: "Press the Health check button to find duplicates." } });
  });
});

describe("describing one row without inventing facts", () => {
  const cols: Column[] = [
    { key: "name", label: "Name", type: "text" },
    { key: "amount", label: "Amount", type: "currency" },
    { key: "due", label: "Due", type: "date" },
  ];
  const sara = { name: "Sara Khan", amount: 1200, due: "2026-01-07" };

  it("does not accept a number that only appears inside another number", () => {
    expect(isFaithfulDescription("Sara Khan owes 2 invoices and is late by 7 days.", sara, cols)).toBe(false);
    expect(isFaithfulDescription("Sara Khan owes 1,200 and it is due on 2026-01-07.", sara, cols)).toBe(true);
  });

  it("rejects numbers in words and a guessed gender", () => {
    expect(isFaithfulDescription("Sara Khan owes 1,200 and it is overdue by two weeks.", sara, cols)).toBe(false);
    expect(isFaithfulDescription("Sara Khan owes 1,200 and she has not paid yet.", sara, cols)).toBe(false);
    expect(isFaithfulDescription("Sara Khan owes 1,200 and they have not paid yet.", sara, cols)).toBe(true);
  });
});

describe("tabs in the assistant", () => {
  const tabs = [
    { id: "00000000-0000-4000-8000-000000000001", label: "Customers", rowCount: 12, current: true },
    { id: "00000000-0000-4000-8000-000000000002", label: "Orders", rowCount: 1, },
  ];
  const base = { datasetName: "Book - Customers", columns: [], rowCount: 12, sampleRows: [], today: "2026-12-18" };
  const okPlan = (plan: unknown) => ({ ok: true as const, plan: plan as ActionPlan });
  const okQuery = (plan: unknown) => ({ ok: true as const, plan: plan as QueryPlan });
  const turns: AiTurn[] = [{ role: "user", text: "add a tab called Stock" }];
  const reply = (change: unknown) => JSON.stringify({ type: "tab", change, text: "Okay." });
  const resolve = (text: string) =>
    resolveIntent({ turns, ask: async () => ({ ok: true, text }), validateQuery: okQuery, validatePlan: okPlan, validateTab: (change) => validateTabChange(change, tabs) });

  it("lists the tabs and the tab shape in the prompt, with the open one marked", () => {
    const prompt = buildDataSystemPrompt({ ...base, tabs });
    expect(prompt).toContain('{"type":"tab"');
    expect(prompt).toContain(`id "${tabs[0].id}", name "Customers", 12 rows (the table open now)`);
    expect(prompt).toContain(`id "${tabs[1].id}", name "Orders", 1 rows`);
    expect(buildDataSystemPrompt(base)).not.toContain('{"type":"tab"');
  });

  it("accepts a valid change and checks it against the real tabs", async () => {
    const out = await resolve(reply({ op: "add", name: " Stock ", columns: [{ label: "Item", type: "text" }, { label: "Qty", type: "number" }, { label: "", type: "text" }] }));
    expect(out).toMatchObject({ ok: true, intent: { type: "tab", change: { op: "add", name: "Stock", columns: [{ label: "Item", type: "text" }, { label: "Qty", type: "number" }] } } });
    const renamed = await resolve(reply({ op: "rename", tab: "orders", name: "Sales" }));
    expect(renamed).toMatchObject({ ok: true, intent: { change: { op: "rename", tabId: tabs[1].id, from: "Orders", name: "Sales" } } });
    const removed = await resolve(reply({ op: "remove", tab: tabs[1].id }));
    expect(removed).toMatchObject({ ok: true, intent: { change: { op: "remove", tabId: tabs[1].id, label: "Orders", rowCount: 1 } } });
  });

  it("refuses a tab that does not exist, a name already used, and removing the only sheet", async () => {
    const asks = async (change: unknown, list = tabs) =>
      validateTabChange(change, list);
    expect(await asks({ op: "remove", tab: "nope" })).toMatchObject({ ok: false });
    expect(await asks({ op: "add", name: "ORDERS" })).toMatchObject({ ok: false });
    expect(await asks({ op: "rename", tab: tabs[0].id, name: "orders" })).toMatchObject({ ok: false });
    expect(await asks({ op: "rename", tab: tabs[0].id, name: "Customers" })).toMatchObject({ ok: false });
    expect(await asks({ op: "remove", tab: tabs[0].id }, [tabs[0]])).toMatchObject({ ok: false });
    expect(await asks({ op: "fly" })).toMatchObject({ ok: false });
    expect(await asks("add")).toMatchObject({ ok: false });
  });

  it("rejects a tab reply when tabs are not offered, then lets the retry through", async () => {
    const ask = vi
      .fn<(t: AiTurn[]) => Promise<AiResult>>()
      .mockResolvedValueOnce({ ok: true, text: reply({ op: "add", name: "Stock" }) })
      .mockResolvedValueOnce({ ok: true, text: JSON.stringify({ type: "answer", text: "Tabs cannot be changed here." }) });
    const out = await resolveIntent({ turns, ask, validateQuery: okQuery, validatePlan: okPlan });
    expect(out).toMatchObject({ ok: true, intent: { type: "answer" } });
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("words each change with real names and numbers, and reads it back from storage", () => {
    expect(describeTabChange({ op: "add", name: "Stock" })).toContain('"Stock"');
    expect(describeTabChange({ op: "rename", tabId: "x", from: "A", name: "B" })).toContain('"A" to "B"');
    const removal = describeTabChange({ op: "remove", tabId: "x", label: "Orders", rowCount: 1200 });
    expect(removal).toContain("1,200 rows");
    expect(removal).toContain("can't be undone");
    const change = { op: "remove" as const, tabId: "x", label: "Orders", rowCount: 5, nextSlug: "book-customers" };
    expect(parseTabChange(JSON.parse(JSON.stringify(change)))).toEqual(change);
    expect(parseTabChange({ op: "remove", tabId: "x" })).toBeNull();
    expect(parseTabChange({ op: "add", name: "" })).toBeNull();
    expect(parseTabChange("add")).toBeNull();
  });
});

describe("describeQueryResult with filters", () => {
  const rows = { kind: "rows" as const, total: 3, rows: makeRows(3), columns: [], scope: "Status is Unpaid" };

  it("says which filters matched the rows", () => {
    expect(describeQueryResult(rows)).toBe("Found 3 rows where Status is Unpaid.");
  });

  it("is unchanged when every row was considered", () => {
    expect(describeQueryResult({ ...rows, scope: undefined })).toBe("Found 3 rows.");
  });
});
