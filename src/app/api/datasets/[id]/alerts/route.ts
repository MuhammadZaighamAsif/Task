import { z } from "zod";
import { ALERT_OPS, MAX_ALERTS, evaluateAlert, isTriggered } from "@/lib/data/alerts";
import { validateQuery } from "@/lib/data/engine";
import { authorizeDataset, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { addAlert, listAlerts } from "@/lib/data/alert-store";
import { loadAllRows } from "@/lib/data/store";

export const maxDuration = 30;

/** The alerts of this spreadsheet, each with the number counted from the live rows right now (one read serves them all). */
export async function GET(_request: Request, ctx: RouteContext<"/api/datasets/[id]/alerts">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id, (db) => listAlerts(db, id));
  if (!found.ok) return found.response;
  const { dataset, supabase } = found;
  const records = found.extra;

  try {
    if (records.length === 0) return json({ alerts: [] });
    const rows = await loadAllRows(supabase, id, dataset.rowCount);
    const alerts = records.map((alert) => {
      const value = evaluateAlert(rows, dataset.columns, alert.plan);
      return { ...alert, value, triggered: alert.active && isTriggered(value, alert.op, alert.threshold) };
    });
    return json({ alerts });
  } catch (e) {
    return errorResponse(e, "datasets:alerts");
  }
}

const createSchema = z.object({
  name: z.string().trim().min(1, "Give the alert a name.").max(120),
  plan: z.unknown(),
  op: z.enum(ALERT_OPS),
  threshold: z.number().finite("Type a number to compare with."),
  notifyEmail: z.boolean().optional(),
});

/** POST { name, plan, op, threshold, notifyEmail? }: start watching a number. The plan is checked against the columns. */
export async function POST(request: Request, ctx: RouteContext<"/api/datasets/[id]/alerts">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id, (db) => listAlerts(db, id));
  if (!found.ok) return found.response;
  const { dataset, viewer, supabase } = found;

  const parsed = createSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "That alert couldn't be saved.");
  const checked = validateQuery(parsed.data.plan, dataset.columns);
  if (!checked.ok) return badRequest(checked.error);
  // One number to watch: a single measured value or a row count, not a chart or a list.
  if (!checked.plan.aggregate || checked.plan.aggregate.groupBy) return badRequest("An alert watches one number, such as a total or a count.");
  if (found.extra.length >= MAX_ALERTS) {
    return json({ error: "alert_limit", message: `You can keep up to ${MAX_ALERTS} alerts on a sheet. Remove one first.` }, 409);
  }

  try {
    const alert = await addAlert(supabase, {
      ownerId: viewer.user.id,
      datasetId: id,
      name: parsed.data.name,
      plan: checked.plan,
      op: parsed.data.op,
      threshold: parsed.data.threshold,
      notifyEmail: parsed.data.notifyEmail ?? true,
    });
    return json({ alert }, 201);
  } catch (e) {
    return errorResponse(e, "datasets:alerts");
  }
}
