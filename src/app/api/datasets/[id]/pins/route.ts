import { z } from "zod";
import { runQuery, validateQuery } from "@/lib/data/engine";
import { authorizeDataset, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { addPin, listPins } from "@/lib/data/pin-store";
import { MAX_PINS, PIN_KINDS, planKey } from "@/lib/data/pins";
import { loadAllRows } from "@/lib/data/store";
import type { QueryResult } from "@/lib/data/types";

export const maxDuration = 30;

/** The pins of this spreadsheet, each with its numbers counted from the live rows (one read of the rows serves them all). */
export async function GET(request: Request, ctx: RouteContext<"/api/datasets/[id]/pins">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id, (db) => listPins(db, id));
  if (!found.ok) return found.response;
  const { dataset, supabase } = found;
  const records = found.extra;

  try {
    if (records.length === 0) return json({ pins: [] });
    // ?plans=1: only what is pinned, without counting anything. The Charts panel uses it to mark charts as pinned.
    if (new URL(request.url).searchParams.get("plans") === "1") {
      return json({ pins: records.map((pin) => ({ id: pin.id, title: pin.title, plan: pin.plan, kind: pin.kind, result: null })) });
    }
    const rows = await loadAllRows(supabase, id, dataset.rowCount);
    const pins = records.map((pin) => {
      // A pin whose column was deleted or retyped no longer runs: keep it, so the person can unpin it.
      const checked = validateQuery(pin.plan, dataset.columns);
      let result: QueryResult | null = null;
      if (checked.ok) {
        const run = runQuery(rows, dataset.columns, checked.plan);
        if (run.kind === "groups") result = run;
      }
      return { id: pin.id, title: pin.title, plan: pin.plan, kind: pin.kind, result };
    });
    return json({ pins });
  } catch (e) {
    return errorResponse(e, "datasets:pins");
  }
}

const pinSchema = z.object({
  title: z.string().trim().min(1, "Give the chart a title.").max(120),
  plan: z.unknown(),
  kind: z.enum(PIN_KINDS).nullish(),
});

/** POST { title, plan, kind? }: keep a chart on the sheet. The plan is checked against the columns, like any question. */
export async function POST(request: Request, ctx: RouteContext<"/api/datasets/[id]/pins">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id, (db) => listPins(db, id));
  if (!found.ok) return found.response;
  const { dataset, viewer, supabase } = found;

  const parsed = pinSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "That chart couldn't be pinned.");
  const checked = validateQuery(parsed.data.plan, dataset.columns);
  if (!checked.ok) return badRequest(checked.error);
  if (!checked.plan.aggregate?.groupBy) return badRequest("Only charts that group values can be pinned.");

  const existing = found.extra;
  if (!existing.some((pin) => planKey(pin.plan) === planKey(checked.plan)) && existing.length >= MAX_PINS) {
    return json({ error: "pin_limit", message: `You can pin up to ${MAX_PINS} charts on a sheet. Unpin one first.` }, 409);
  }

  try {
    const pin = await addPin(supabase, {
      ownerId: viewer.user.id,
      datasetId: id,
      title: parsed.data.title,
      plan: checked.plan,
      kind: parsed.data.kind ?? null,
      existing,
    });
    return json({ pin: { id: pin.id, title: pin.title, plan: pin.plan, kind: pin.kind } }, 201);
  } catch (e) {
    return errorResponse(e, "datasets:pins");
  }
}
