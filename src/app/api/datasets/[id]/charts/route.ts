import { generate } from "@/lib/ai/gemini";
import {
  autoSuggestions,
  buildChartPrompt,
  mergeSuggestions,
  parseChartSuggestions,
  profileColumns,
  type ChartSuggestion,
} from "@/lib/data/charts";
import { runQuery } from "@/lib/data/engine";
import { authorizeDataset, errorResponse, json } from "@/lib/data/http";
import { loadAllRows } from "@/lib/data/store";
import type { QueryResult } from "@/lib/data/types";
import { consumeUsage, refundUsage } from "@/lib/entitlements";

export const maxDuration = 60;

const AI_TIMEOUT_MS = 15_000;

type ChartCard = { id: string; title: string; reason: string; source: ChartSuggestion["source"]; plan: ChartSuggestion["plan"]; result: QueryResult };

/**
 * POST /api/datasets/[id]/charts: the charts that help most for this sheet.
 * The model picks what to chart; code checks each pick against the columns and computes every number.
 * Code also proposes charts, so the answer is useful even when the model is out of quota or unavailable.
 */
export async function POST(request: Request, ctx: RouteContext<"/api/datasets/[id]/charts">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;
  const { dataset, viewer, supabase } = found;

  try {
    const rows = await loadAllRows(supabase, id, dataset.rowCount);
    const profiles = profileColumns(dataset.columns, rows);
    const auto = autoSuggestions(dataset.columns, profiles, rows.length);

    // ?mode=auto: only the charts code can pick. Instant, free, and no AI message is used; the panel shows it first.
    const autoOnly = new URL(request.url).searchParams.get("mode") === "auto";
    let ai: ChartSuggestion[] = [];
    let aiNote: string | null = null;

    if (rows.length === 0) {
      return json({ charts: [], ai: false, note: "Add some rows first, then charts can be suggested." });
    }

    let usage;
    if (!autoOnly) {
      try {
        usage = await consumeUsage(viewer, "npc_message");
      } catch {
        usage = null;
      }
    }
    if (autoOnly) {
      // Nothing to explain: the AI picks are on their way in a second request.
    } else if (!usage) {
      aiNote = "The AI picks are unavailable right now. These charts come from your data directly.";
    } else if (!usage.allowed) {
      aiNote = "You've used today's AI messages, so these charts come from your data directly.";
    } else {
      const prompt = buildChartPrompt({ datasetName: dataset.name, rowCount: rows.length, profiles });
      const result = await generate({
        system: prompt.system,
        turns: [{ role: "user", text: prompt.user }],
        json: true,
        temperature: 0.2,
        maxOutputTokens: 700,
        timeoutMs: AI_TIMEOUT_MS,
        // Picking columns is a small, structured task: thinking only adds seconds.
        thinkingBudget: 0,
      });
      if (result.ok) {
        ai = parseChartSuggestions(result.text, dataset.columns, profiles, rows.length);
      } else {
        // The model could not help: give the message back and fall through to the charts code found.
        await refundUsage("npc_message");
        aiNote = "The AI couldn't suggest charts just now. These come from your data directly.";
      }
    }

    const charts: ChartCard[] = [];
    for (const suggestion of mergeSuggestions(ai, auto)) {
      const result = runQuery(rows, dataset.columns, suggestion.plan);
      // One bar, or nothing, is not a chart.
      if (result.kind !== "groups" || result.groups.length < 2) continue;
      charts.push({ id: suggestion.id, title: suggestion.title, reason: suggestion.reason, source: suggestion.source, plan: suggestion.plan, result });
    }

    return json({
      charts,
      ai: ai.length > 0,
      note: charts.length === 0 ? "Nothing in this sheet charts well yet. Ask the assistant for a specific chart." : aiNote,
    });
  } catch (e) {
    return errorResponse(e, "charts");
  }
}
