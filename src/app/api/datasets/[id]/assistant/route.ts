import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_NOT_CONFIGURED_MESSAGE, assistantErrorMessage, buildTurns, createChatRequestSchema } from "@/lib/ai/assistant";
import {
  COPILOT_LIMITS,
  UNMAPPED_MESSAGE,
  buildActionReply,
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
import { runCompare, runQuery, validateCompare, validatePlan, validateQuery, type CompareSheet } from "@/lib/data/engine";
import { buildPreview, getDataset, loadAllRows, loadFirstRows } from "@/lib/data/store";
import type { ActionPlan, DataRow, DatasetSummary, QueryResult } from "@/lib/data/types";
import { consumeUsage, getViewer, refundUsage } from "@/lib/entitlements";
import { isConfigured } from "@/lib/env";
import { LIMIT_REACHED, type LimitReachedBody } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const idSchema = z.string().uuid();
// The other sheets the user picked under "Also use another sheet". Each one is re-checked against their own data below.
const schema = createChatRequestSchema().extend({
  extraDatasetIds: z.array(idSchema).max(COPILOT_LIMITS.maxExtraSheets).optional(),
});

function json(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * One extra, optional model call: describe the single row a question matched. It sends only that
 * row, is checked in code against the row's real values, and any failure just means the plain reply.
 */
async function describeRow(
  messages: readonly { role: string; content: string }[],
  datasetName: string,
  columns: DatasetSummary["columns"],
  row: DataRow["data"],
): Promise<string | null> {
  try {
    const question = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const prompt = buildDescribeRowPrompt({ question, datasetName, columns, row });
    const out = await generate({ ...prompt, temperature: 0.2, maxOutputTokens: 260, timeoutMs: 12_000 });
    if (!out.ok) return null;
    const text = out.text.trim();
    return isFaithfulDescription(text, row, columns) ? text : null;
  } catch {
    return null;
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer();
  if (!viewer || viewer.isGuest) return json({ error: "unauthenticated" }, 401);

  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return json({ error: "not_found", message: "We couldn't find that table." }, 404);

  const supabase = await createClient();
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
  const extraIds = [...new Set(parsed.data.extraDatasetIds ?? [])].filter((extra) => extra !== id);
  const others: DatasetSummary[] = [];
  try {
    for (const extra of extraIds) {
      const found = await getDataset(supabase, extra);
      if (!found) {
        return json({ error: "not_found", message: "One of the other sheets couldn't be found. Pick it again and retry." }, 404);
      }
      others.push(found);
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
    const sample = await loadFirstRows(supabase, id, COPILOT_LIMITS.sampleRows);
    const otherSheets: OtherSheetInput[] = await Promise.all(
      others.map(async (other) => ({
        id: other.id,
        name: other.name,
        columns: other.columns,
        rowCount: other.rowCount,
        sampleRows: (await loadFirstRows(supabase, other.id, COPILOT_LIMITS.otherSampleRows)).map((row) => row.data),
      })),
    );
    const system = buildDataSystemPrompt({
      datasetName: dataset.name,
      columns: dataset.columns,
      rowCount: dataset.rowCount,
      sampleRows: sample.map((row) => row.data),
      today: new Date().toISOString().slice(0, 10),
      otherSheets,
    });

    const compareSheets: CompareSheet[] = others.map((o) => ({ id: o.id, name: o.name, columns: o.columns }));
    const resolved = await resolveIntent({
      turns: buildTurns(messages),
      ask: (turns: AiTurn[]) =>
        generate({ system, turns, json: true, temperature: 0.2, maxOutputTokens: 1800, timeoutMs: 40_000 }),
      validateQuery: (plan) => validateQuery(plan, dataset.columns),
      validatePlan: (plan) => validatePlan(plan, dataset.columns),
      ...(compareSheets.length > 0
        ? { validateCompare: (plan: unknown) => validateCompare(plan, dataset.columns, compareSheets) }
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
        const described = await describeRow(messages, dataset!.name, result.columns, result.rows[0].data);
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

    if (intent.type === "action") {
      const preview = await previewFor(intent.plan);
      const body: CopilotResponse = { reply: buildActionReply(preview), preview, usage: counted };
      return json(body, 200);
    }

    // Several questions and at most one change, all from one model call and one usage unit.
    const parts: CopilotPart[] = [];
    for (const question of intent.queries) {
      const result = await execute(question.query);
      parts.push({ text: renderQueryReply(question.text, result), result: capResult(result) });
    }
    const preview = intent.action ? await previewFor(intent.action.plan) : null;
    const body: CopilotResponse = {
      reply: buildMultiReply({ answered: parts.length, preview, dropped: intent.dropped, moreChanges: intent.moreChanges }),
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
