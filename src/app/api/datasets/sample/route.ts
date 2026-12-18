import { z } from "zod";
import { authorize, badRequest, errorResponse, json, limitReached, readJson } from "@/lib/data/http";
import { getSample } from "@/lib/data/samples";
import { countDatasets, createDatasetFromRows } from "@/lib/data/store";

const bodySchema = z.object({ sampleId: z.string().min(1).max(60) });

/** POST /api/datasets/sample { sampleId }: create a dataset from a built-in sample. */
export async function POST(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  const { viewer, supabase } = auth;

  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Choose a sample to load.");
  const sample = getSample(parsed.data.sampleId);
  if (!sample) return badRequest("We don't have a sample with that name.");

  try {
    const existing = await countDatasets(supabase);
    if (existing >= viewer.limits.datasets) return limitReached("datasets", existing, viewer.limits.datasets);
    const id = await createDatasetFromRows(supabase, {
      ownerId: viewer.user.id,
      name: sample.name,
      sourceFilename: sample.sourceFilename,
      columns: sample.columns,
      rows: sample.rows.slice(0, viewer.limits.rowsPerDataset),
      summary: `Loaded the "${sample.name}" sample`,
      actor: "system",
    });
    return json({ id }, 201);
  } catch (e) {
    return errorResponse(e, "datasets:sample");
  }
}
