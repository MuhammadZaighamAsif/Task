import { z } from "zod";
import { filterRows, sortRows, validateWhere } from "@/lib/data/engine";
import { authorizeDataset, authorizeDatasetRead, badRequest, errorResponse, json, readJson } from "@/lib/data/http";
import { rowDataSchema } from "@/lib/data/schemas";
import { applyActionDetailed, isUuid, loadAllRows, queryRowsPage } from "@/lib/data/store";
import type { Db } from "@/lib/data/store";
import type { DataRow, Where } from "@/lib/data/types";

const querySchema = z.object({
  search: z.string().max(200).optional(),
  sort: z.string().max(60).optional(),
  dir: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
  /** Start after this many rows. Overrides `page`; lets a scrolling table continue exactly where it stopped. */
  offset: z.coerce.number().int().min(0).max(1_000_000).optional(),
  where: z.string().max(50_000).optional(),
});

const bodySchema = z.object({ data: rowDataSchema });

function rowMatchesSearch(row: DataRow, needle: string): boolean {
  return Object.values(row.data).some((v) => v !== null && v !== undefined && String(v).toLowerCase().includes(needle));
}

/** GET /api/datasets/[id]/rows?search=&sort=&dir=&page=&pageSize=&where= */
export async function GET(request: Request, ctx: RouteContext<"/api/datasets/[id]/rows">) {
  const { id } = await ctx.params;
  const raw = Object.fromEntries(new URL(request.url).searchParams);
  for (const k of Object.keys(raw)) if (raw[k] === "") delete raw[k];
  const parsed = querySchema.safeParse(raw);
  if (!parsed.success) return badRequest("Those table options aren't valid.");
  const { search, sort, dir, page, pageSize } = parsed.data;
  const offset = parsed.data.offset ?? (page - 1) * pageSize;

  // The common case (no sort, no filter) needs nothing from the dataset to read its rows, so the
  // rows are fetched at the same time as the ownership check instead of after it.
  const prefetchRows =
    !sort && !parsed.data.where && isUuid(id)
      ? (db: Db) => queryRowsPage(db, { datasetId: id, search, direction: dir, numeric: false, offset, limit: pageSize })
      : undefined;
  const found = await authorizeDatasetRead(id, prefetchRows);
  if (!found.ok) return found.response;
  const { dataset, supabase } = found;

  const sortColumn = sort ? dataset.columns.find((c) => c.key === sort) : undefined;
  if (sort && !sortColumn) return badRequest("We can't sort by a column that doesn't exist.");

  let where: Where | null = null;
  if (parsed.data.where) {
    let rawWhere: unknown;
    try {
      rawWhere = JSON.parse(parsed.data.where);
    } catch {
      return badRequest("The filter couldn't be read.");
    }
    const checked = validateWhere(rawWhere, dataset.columns);
    if (!checked.ok) return badRequest(checked.error, "invalid_filter");
    if (checked.where.filters.length > 0) where = checked.where;
  }

  try {
    if (!where) {
      const result = found.extra ?? await queryRowsPage(supabase, {
        datasetId: id,
        search,
        sortKey: sortColumn?.key,
        direction: dir,
        numeric: sortColumn?.type === "number" || sortColumn?.type === "currency",
        offset,
        limit: pageSize,
      });
      return json({ rows: result.rows, total: result.total, page, pageSize });
    }

    // Filters are evaluated by the same engine the assistant uses, over all rows.
    let rows = filterRows(await loadAllRows(supabase, id, dataset.rowCount), where, dataset.columns);
    if (search) {
      const needle = search.trim().toLowerCase();
      if (needle) rows = rows.filter((r) => rowMatchesSearch(r, needle));
    }
    if (sortColumn) rows = sortRows(rows, sortColumn, dir);
    return json({ rows: rows.slice(offset, offset + pageSize), total: rows.length, page, pageSize });
  } catch (e) {
    return errorResponse(e, "rows:list");
  }
}

/** POST /api/datasets/[id]/rows { data }: add one row (logged, undoable). */
export async function POST(request: Request, ctx: RouteContext<"/api/datasets/[id]/rows">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;

  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Send the new row as { data: { column: value } }.");
  try {
    const result = await applyActionDetailed(found.supabase, {
      ownerId: found.viewer.user.id,
      datasetId: id,
      plan: { kind: "insert", rows: [parsed.data.data] },
      actor: "user",
      dataset: found.dataset,
      rowLimit: found.viewer.limits.rowsPerDataset,
    });
    // The change record already holds the stored row, so there is no need to read it back.
    const change = result.changes[0];
    if (!change?.rowId || !change.after) throw new Error("inserted row not found");
    const row: DataRow = { id: change.rowId, position: change.position ?? 0, data: change.after, updatedAt: new Date().toISOString() };
    return json({ row, changeId: result.changeId }, 201);
  } catch (e) {
    return errorResponse(e, "rows:create");
  }
}
