import { z } from "zod";
import { AI_NOT_CONFIGURED_MESSAGE, assistantErrorMessage, buildTurns, createChatRequestSchema } from "@/lib/ai/assistant";
import {
  COPILOT_LIMITS,
  UNMAPPED_MESSAGE,
  buildActionReply,
  buildCopyNotes,
  buildDataSystemPrompt,
  buildDescribeRowPrompt,
  buildMultiReply,
  capResult,
  isComparePlan,
  isFaithfulDescription,
  renderQueryReply,
  resolveIntent,
  type AnyQuery,
  type CopilotPart,
  type CopilotResponse,
  type OtherSheetInput,
} from "@/lib/ai/data-copilot";
import { generate, type AiTurn } from "@/lib/ai/gemini";
import {
  MAX_INSERT_ROWS,
  buildCopiedRows,
  runCompare,
  runQuery,
  validateCompare,
  validateCopy,
  validatePlan,
  validateQuery,
  type CompareSheet,
} from "@/lib/data/engine";
import { json } from "@/lib/data/http";
import { buildPreview, getDataset, listWorkbookTabs, loadAllRows, loadFirstRows } from "@/lib/data/store";
import type { ActionPlan, ActionPreview, CopyRowsPlan, DataRow, DatasetSummary, QueryResult } from "@/lib/data/types";
import { consumeUsage, getViewer, refundUsage } from "@/lib/entitlements";
import { isConfigured } from "@/lib/env";
import { LIMIT_REACHED, type LimitReachedBody } from "@/lib/plans";
import { describeTabChange, validateTabChange, type TabInfo } from "@/lib/data/workbook";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/**
 * Every model call of one request must finish inside this budget, so the function is never cut off at
 * `maxDuration` (which would skip the refund and show the user a bare gateway error).
 */
const REQUEST_BUDGET_MS = 52_000;
/** Kept back for reading rows, building the preview and answering. */
const RESERVE_MS = 6_000;
const MIN_MODEL_CALL_MS = 6_000;
const MAX_MODEL_CALL_MS = 25_000;

const idSchema = z.string().uuid();
// The other sheets the user picked under "Also use another sheet". Each one is re-checked against their own data below.
const schema = createChatRequestSchema().extend({
  extraDatasetIds: z.array(idSchema).max(COPILOT_LIMITS.maxExtraSheets).optional(),
});

/**
 * One extra, optional model call: describe the single row a question matched. It sends only that
 * row, is checked in code against the row's real values, and any failure just means the plain reply.
 */
async function describeRow(
  messages: readonly { role: string; content: string }[],
  datasetName: string,
  columns: DatasetSummary["columns"],
  row: DataRow["data"],
  timeoutMs: number,
): Promise<string | null> {
  try {
    const question = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const prompt = buildDescribeRowPrompt({ question, datasetName, columns, row });
    const out = await generate({ ...prompt, temperature: 0.2, maxOutputTokens: 260, timeoutMs });
    if (!out.ok) return null;
    const text = out.text.trim();
    return isFaithfulDescription(text, row, columns) ? text : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now();
  const remainingMs = () => REQUEST_BUDGET_MS - (Date.now() - startedAt);
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return json({ error: "unauthenticated" }, 401);

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return json({ error: "not_found", message: "We couldn't find that table." }, 404);

  const supabase = await createClient();
  // Independent of the checks below, so it runs alongside them instead of after.
  const workbookTabsLoading = listWorkbookTabs(supabase, id).then(
    (tabs) => tabs,
    () => [],
  );
  const lookup = await getDataset(supabase, id).then(
    (found) => ({ ok: true as const, found }),
    () => ({ ok: false as const }),
  );
  if (!lookup.ok) {
    console.error("[data-copilot] dataset lookup failed");
    return json({ error: "server_error", message: "We couldn't load your table. Please try again." }, 500);
  }
  const dataset = lookup.found;
  if (!dataset) return json({ error: "not_found", message: "We couldn't find that table." }, 404);

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ error: "invalid_request", message: "That request couldn't be read." }, 400);
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return json(
      { error: "invalid_request", message: "Please send between 1 and 20 messages of up to 4,000 characters each, ending with yours." },
      400,
    );
  }
  const { messages } = parsed.data;

  // Every extra sheet must be one of the user's own (the client is RLS-scoped) and not the open one.
  // The other tabs of the sheet's own workbook are included without the user picking them; picked sheets come first.
  const workbookTabs = await workbookTabsLoading;
  const siblingIds = workbookTabs.map((tab) => tab.id).filter((tabId) => tabId !== id);
  // The tabs the assistant may add to, rename or remove: this workbook's, or just this sheet when it is on its own.
  const tabs: (TabInfo & { current?: boolean; slug: string })[] =
    workbookTabs.length >= 2
      ? workbookTabs.map((tab) => ({ id: tab.id, label: tab.label, rowCount: tab.rowCount, slug: tab.slug, ...(tab.id === id ? { current: true } : {}) }))
      : [{ id, label: dataset.name, rowCount: dataset.rowCount, slug: dataset.slug, current: true }];
  const picked = [...new Set(parsed.data.extraDatasetIds ?? [])].filter((extra) => extra !== id);
  const extraIds = [...new Set([...picked, ...siblingIds])].slice(0, COPILOT_LIMITS.maxOtherSheets);
  const others: DatasetSummary[] = [];
  try {
    const found = await Promise.all(extraIds.map((extra) => getDataset(supabase, extra)));
    for (const other of found) {
      if (!other) {
        return json({ error: "not_found", message: "One of the other sheets couldn't be found. Pick it again and retry." }, 404);
      }
      others.push(other);
    }
  } catch {
    console.error("[data-copilot] extra dataset lookup failed");
    return json({ error: "server_error", message: "We couldn't load your other sheet. Please try again." }, 500);
  }

  let usage;
  try {
    usage = await consumeUsage(viewer, "npc_message");
  } catch {
    console.error("[data-copilot] usage check failed");
    return json({ error: "server_error", message: "We couldn't check your usage. Please try again." }, 500);
  }
  if (!usage.allowed) {
    const body: LimitReachedBody = { error: LIMIT_REACHED, limit: "npc_message", used: usage.used, max: usage.max };
    return json(body, 402);
  }

  if (!isConfigured.gemini()) {
    await refundUsage("npc_message");
    return json({ error: "ai_unavailable", message: AI_NOT_CONFIGURED_MESSAGE }, 503);
  }

  // Everything below can fail after usage was consumed: give it back in that case.
  try {
    // The model only sees a small sample. The full table is read later, and only if the answer needs it.
    // The open sheet's sample and the other sheets' samples are read at the same time.
    const loadOther = async (other: DatasetSummary): Promise<OtherSheetInput> => ({
      id: other.id,
      name: other.name,
      columns: other.columns,
      rowCount: other.rowCount,
      sampleRows: (await loadFirstRows(supabase, other.id, COPILOT_LIMITS.otherSampleRows)).map((row) => row.data),
      ...(siblingIds.includes(other.id) ? { sameWorkbook: true } : {}),
    });
    const [sample, otherSheets] = await Promise.all([
      loadFirstRows(supabase, id, COPILOT_LIMITS.sampleRows),
      Promise.all(others.map(loadOther)),
    ]);
    const system = buildDataSystemPrompt({
      datasetName: dataset.name,
      columns: dataset.columns,
      rowCount: dataset.rowCount,
      sampleRows: sample.map((row) => row.data),
      today: new Date().toISOString().slice(0, 10),
      otherSheets,
      tabs,
    });

    const compareSheets: CompareSheet[] = others.map((o) => ({ id: o.id, name: o.name, columns: o.columns }));
    const turns = buildTurns(messages);
    // Numbers a plain "answer" may repeat: what the user wrote, plus facts the prompt gave the model.
    const allowedText = [
      ...turns.filter((t) => t.role === "user").map((t) => t.text),
      dataset.name,
      String(dataset.rowCount),
      ...dataset.columns.map((c) => c.label),
      ...others.flatMap((o) => [o.name, String(o.rowCount), ...o.columns.map((c) => c.label)]),
    ].join("\n");
    const resolved = await resolveIntent({
      turns,
      allowedText,
      ask: async (attemptTurns: AiTurn[]) => {
        const timeoutMs = Math.min(MAX_MODEL_CALL_MS, remainingMs() - RESERVE_MS);
        if (timeoutMs < MIN_MODEL_CALL_MS) return { ok: false as const, kind: "timeout" as const, message: "The AI took too long to answer." };
        return generate({ system, turns: attemptTurns, json: true, temperature: 0.2, maxOutputTokens: 1800, timeoutMs });
      },
      validateTab: (change) => validateTabChange(change, tabs),
      validateQuery: (plan) => validateQuery(plan, dataset.columns),
      validatePlan: (plan) => validatePlan(plan, dataset.columns),
      ...(compareSheets.length > 0
        ? {
            validateCompare: (plan: unknown) => validateCompare(plan, dataset.columns, compareSheets),
            validateCopy: (plan: unknown) => validateCopy(plan, dataset.columns, compareSheets),
          }
        : {}),
    });

    if (!resolved.ok && resolved.reason === "ai") {
      await refundUsage("npc_message");
      return json({ error: "ai_unavailable", message: assistantErrorMessage(resolved.kind) }, 503);
    }

    if (!resolved.ok) {
      // The model ran but nothing usable came out: the user got no value, so give the message back.
      await refundUsage("npc_message");
      const body: CopilotResponse = {
        reply: UNMAPPED_MESSAGE,
        usage: { used: Math.max(0, usage.used - 1), max: usage.max },
      };
      return json(body, 200);
    }

    const { intent } = resolved;
    const counted = { used: usage.used, max: usage.max };

    if (intent.type === "answer") {
      const body: CopilotResponse = { reply: intent.text, usage: counted };
      return json(body, 200);
    }

    if (intent.type === "tab") {
      // Nothing changes here: the person confirms, and the browser then uses the same tab endpoints as the buttons.
      let change = intent.change;
      if (change.op === "remove" && change.tabId === id) {
        const index = tabs.findIndex((t) => t.id === id);
        const next = tabs[index - 1] ?? tabs[index + 1];
        if (next) change = { ...change, nextSlug: next.slug };
      }
      const body: CopilotResponse = { reply: describeTabChange(change), tabChange: change, usage: counted };
      return json(body, 200);
    }

    // Rows are read lazily, once per sheet, and only when a query is actually executed.
    let ownRows: Promise<DataRow[]> | null = null;
    const loadOwn = () => (ownRows ??= loadAllRows(supabase, id, dataset.rowCount));
    const otherRows = new Map<string, Promise<DataRow[]>>();

    async function execute(query: AnyQuery): Promise<QueryResult> {
      if (!isComparePlan(query)) return runQuery(await loadOwn(), dataset!.columns, query);
      // The plan was validated against the selected sheets; check again at the point of use.
      const other = others.find((o) => o.id === query.other.datasetId);
      if (!other) throw new Error("compare target is not one of the selected sheets");
      let loading = otherRows.get(other.id);
      if (!loading) {
        loading = loadAllRows(supabase, other.id, other.rowCount);
        otherRows.set(other.id, loading);
      }
      const [mine, theirs] = await Promise.all([loadOwn(), loading]);
      return runCompare(mine, dataset!.columns, theirs, { id: other.id, name: other.name, columns: other.columns }, query, dataset!.name);
    }

    if (intent.type === "query") {
      const result = await execute(intent.query);
      let reply = renderQueryReply(intent.text, result);
      // A question about one specific row also gets a short plain-language description of it.
      if (result.kind === "rows" && result.total === 1 && result.rows.length === 1) {
        // Only worth a second model call if there is time left; the plain reply is fine without it.
        const describeMs = Math.min(10_000, remainingMs() - 2_000);
        const described = describeMs >= 4_000 ? await describeRow(messages, dataset!.name, result.columns, result.rows[0].data, describeMs) : null;
        if (described) reply = described;
      }
      const body: CopilotResponse = {
        reply,
        result: capResult(result),
        usage: counted,
      };
      return json(body, 200);
    }

    // Reuse the dataset this request already read, and the plan's own row limit.
    const previewFor = async (plan: ActionPlan) =>
      buildPreview(supabase, id, plan, viewer.user.id, {
        dataset,
        rowLimit: viewer.limits.rowsPerDataset,
        // A question in the same message may already have read every row.
        ...(ownRows ? { rows: await ownRows } : {}),
      });

    /**
     * A copy from another sheet becomes an ordinary insert built from that sheet's real rows, so the
     * preview, the row limit and Undo all work as for any other insert.
     */
    async function prepare(plan: ActionPlan | CopyRowsPlan): Promise<{ preview: ActionPreview | null; note: string; empty?: string }> {
      if (plan.kind !== "copy_rows") return { preview: await previewFor(plan), note: "" };
      const other = others.find((o) => o.id === plan.from.datasetId);
      if (!other) throw new Error("copy source is not one of the selected sheets");
      const source: CompareSheet = { id: other.id, name: other.name, columns: other.columns };
      const outcome = buildCopiedRows(await loadAllRows(supabase, other.id, other.rowCount), source, dataset!.columns, plan);
      if (outcome.rows.length === 0) {
        return { preview: null, note: "", empty: `There are no rows in "${other.name}" to copy with those columns, so nothing would change.` };
      }
      const note = buildCopyNotes({
        sourceName: other.name,
        matched: outcome.matched,
        copied: outcome.rows.length,
        leftOut: outcome.leftOut,
        unconvertible: outcome.unconvertible,
        maxRows: MAX_INSERT_ROWS,
      });
      return { preview: await previewFor({ kind: "insert", rows: outcome.rows }), note };
    }

    if (intent.type === "action") {
      const prepared = await prepare(intent.plan);
      if (!prepared.preview) return json({ reply: prepared.empty ?? UNMAPPED_MESSAGE, usage: counted } satisfies CopilotResponse, 200);
      const reply = [buildActionReply(prepared.preview), prepared.note].filter(Boolean).join(" ");
      const body: CopilotResponse = { reply, preview: prepared.preview, usage: counted };
      return json(body, 200);
    }

    // Several questions and at most one change, all from one model call and one usage unit.
    const parts: CopilotPart[] = [];
    for (const question of intent.queries) {
      const result = await execute(question.query);
      parts.push({ text: renderQueryReply(question.text, result), result: capResult(result) });
    }
    const prepared = intent.action ? await prepare(intent.action.plan) : null;
    const preview = prepared?.preview ?? null;
    const body: CopilotResponse = {
      reply: [
        buildMultiReply({ answered: parts.length, preview, dropped: intent.dropped, moreChanges: intent.moreChanges }),
        prepared?.empty ?? prepared?.note ?? "",
      ]
        .filter(Boolean)
        .join(" "),
      ...(parts.length > 0 ? { parts } : {}),
      ...(preview ? { preview } : {}),
      usage: counted,
    };
    return json(body, 200);
  } catch {
    // Never log row contents or provider payloads.
    console.error("[data-copilot] request failed");
    await refundUsage("npc_message");
    return json(
      { error: "server_error", message: "Something went wrong on our side. Please try again. You haven't been charged for this message." },
      500,
    );
  }
}
