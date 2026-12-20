import { describe, expect, it } from "vitest";
import { customers, invoices } from "./fixtures";
import { otherId, runPipeline, scriptedModel, type Ask } from "./harness";
import { SCENARIOS } from "./scenarios";

describe("assistant scenarios (a scripted model, the real prompt, validation and engine)", () => {
  it("has a unique id and a scripted reply for every scenario", () => {
    const ids = SCENARIOS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of SCENARIOS) {
      expect(s.scripted.length, s.id).toBeGreaterThan(0);
      expect(s.messages[s.messages.length - 1]?.role, s.id).toBe("user");
    }
  });

  for (const scenario of SCENARIOS) {
    it(`${scenario.group}: ${scenario.title}`, async () => {
      const outcome = await runPipeline({ sheet: scenario.sheet, others: scenario.others, tabs: scenario.tabs, messages: scenario.messages, ask: scriptedModel(scenario.scripted) });
      expect(scenario.check(outcome)).toBeNull();
      // A correct reply is accepted the first time: no retry was needed.
      expect(outcome.calls).toBe(1);
    });
  }
});

describe("what the app refuses, whatever the model says", () => {
  const user = (content: string) => [{ role: "user" as const, content }];
  const sheet = customers;

  const reply = (value: unknown) => JSON.stringify(value);
  const run = (replies: string[], messages = user("do it"), others?: typeof invoices[]) => runPipeline({ sheet, others, messages, ask: scriptedModel(replies) });

  it("refuses a delete with no filter, and accepts the corrected one on the second try", async () => {
    const bad = reply({ type: "action", plan: { kind: "delete", where: { filters: [], match: "all" } }, text: "Delete." });
    const good = reply({ type: "action", plan: { kind: "delete", where: { match: "all", filters: [{ column: "status", op: "eq", value: "Overdue" }] } }, text: "Delete." });
    const out = await run([bad, good], user("delete the overdue ones"));
    expect(out.calls).toBe(2);
    expect(out.action?.plan.kind).toBe("delete");
    expect(out.action?.affected).toBe(3);
  });

  it("gives up after the retry when the model keeps using a column that does not exist", async () => {
    const bad = reply({ type: "query", query: { match: "all", filters: [{ column: "country", op: "eq", value: "Pakistan" }] }, text: "{total} found." });
    const out = await run([bad], user("customers in Pakistan"));
    expect(out.resolved.ok).toBe(false);
    expect(out.calls).toBe(2);
    expect(out.action).toBeNull();
  });

  it("does not let an answer state numbers that nobody gave it", async () => {
    const invented = reply({ type: "answer", text: "You have 47 unpaid customers." });
    const honest = reply({ type: "answer", text: "Ask me to count the unpaid customers and I will work it out." });
    const out = await run([invented, honest], user("tell me about unpaid customers"));
    expect(out.calls).toBe(2);
    expect(out.answer).toBe("Ask me to count the unpaid customers and I will work it out.");
  });

  it("allows an answer to repeat a number the person wrote", async () => {
    const out = await run([reply({ type: "answer", text: "Yes, 12 is a fine number of rows to start with." })], user("is 12 rows enough?"));
    expect(out.calls).toBe(1);
  });

  it("refuses a copy or a comparison when no other sheet was offered", async () => {
    const copy = reply({ type: "action", plan: { kind: "copy_rows", from: { datasetId: otherId(0) }, mapping: [{ from: "name", to: "name" }] }, text: "Copy." });
    const compare = reply({ type: "query", query: { kind: "compare", mode: "in_both", column: "email", other: { datasetId: otherId(0), column: "customer_email" } }, text: "{total}" });
    for (const bad of [copy, compare]) {
      const out = await run([bad]);
      expect(out.resolved.ok).toBe(false);
    }
  });

  it("refuses a comparison that names a column the other sheet does not have", async () => {
    const bad = reply({ type: "query", query: { kind: "compare", mode: "missing_in_other", column: "email", other: { datasetId: otherId(0), column: "email" } }, text: "{total}" });
    const out = await runPipeline({ sheet, others: [invoices], messages: user("who has no invoice"), ask: scriptedModel([bad]) });
    expect(out.resolved.ok).toBe(false);
  });

  it("refuses a comparison with a sheet that was not offered", async () => {
    const bad = reply({ type: "query", query: { kind: "compare", mode: "missing_in_other", column: "email", other: { datasetId: "00000000-0000-4000-8000-0000000000ff", column: "customer_email" } }, text: "{total}" });
    const out = await runPipeline({ sheet, others: [invoices], messages: user("who has no invoice"), ask: scriptedModel([bad]) });
    expect(out.resolved.ok).toBe(false);
  });

  it("retries once when the reply is not JSON, then gives up", async () => {
    const out = await run(["Sure! Here you go."]);
    expect(out.resolved).toMatchObject({ ok: false, reason: "unmapped" });
    expect(out.calls).toBe(2);
  });

  it("reports a model failure without a retry", async () => {
    const down: Ask = async () => ({ ok: false, kind: "overloaded", message: "busy" });
    const out = await runPipeline({ sheet, messages: user("how many?"), ask: down });
    expect(out.resolved).toMatchObject({ ok: false, reason: "ai", kind: "overloaded" });
    expect(out.calls).toBe(1);
  });

  it("only ever prepares one change per message", async () => {
    const two = reply({
      type: "multi",
      queries: [],
      action: [
        { plan: { kind: "delete", where: { match: "all", filters: [{ column: "status", op: "eq", value: "Unpaid" }] } }, text: "Delete." },
        { plan: { kind: "add_column", column: { label: "Notes", type: "text" } }, text: "Add." },
      ],
    });
    const out = await run([two]);
    expect(out.action?.plan.kind).toBe("delete");
    expect(out.moreChanges).toBe(true);
  });
});
