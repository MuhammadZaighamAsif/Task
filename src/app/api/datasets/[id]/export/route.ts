import { z } from "zod";
import { buildCsv, buildXlsx, EXPORT_CONTENT_TYPES, exportFilename } from "@/lib/data/export";
import { buildPdf } from "@/lib/data/pdf";
import { authorizeDataset, badRequest, errorResponse } from "@/lib/data/http";
import { loadAllRows } from "@/lib/data/store";

export const maxDuration = 60;

const formatSchema = z.enum(["xlsx", "csv", "pdf"]);

/** GET /api/datasets/[id]/export?format=xlsx|csv|pdf: download the data with the original column labels. */
export async function GET(request: Request, ctx: RouteContext<"/api/datasets/[id]/export">) {
  const { id } = await ctx.params;
  const found = await authorizeDataset(id);
  if (!found.ok) return found.response;

  const format = formatSchema.safeParse(new URL(request.url).searchParams.get("format") ?? "xlsx");
  if (!format.success) return badRequest('Choose a format: "xlsx", "csv" or "pdf".');

  try {
    const rows = await loadAllRows(found.supabase, id, found.dataset.rowCount);
    const filename = exportFilename(found.dataset.name, format.data);
    const { name, columns } = found.dataset;
    const body: BodyInit =
      format.data === "xlsx"
        ? ((await buildXlsx(name, columns, rows)) as unknown as BodyInit)
        : format.data === "pdf"
          ? ((await buildPdf(name, columns, rows)) as unknown as BodyInit)
          : buildCsv(columns, rows);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": EXPORT_CONTENT_TYPES[format.data],
        "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return errorResponse(e, "export");
  }
}
