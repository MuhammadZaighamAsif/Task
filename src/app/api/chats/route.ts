import { z } from "zod";
import { authorize, badRequest, json, readJson } from "@/lib/data/http";
import { isUuid } from "@/lib/data/store";
import { chatRetention } from "@/lib/chats/limits";
import { chatErrorResponse } from "@/lib/chats/respond";
import { createThread, listThreads } from "@/lib/chats/store";

const createSchema = z.object({
  datasetId: z.string().refine(isUuid, "Invalid spreadsheet id.").nullish(),
  messages: z.array(z.unknown()).min(1).max(200),
});

/** GET /api/chats?datasetId=<uuid>: saved conversations for one spreadsheet, or the general assistant when omitted. */
export async function GET(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;

  const raw = new URL(request.url).searchParams.get("datasetId");
  if (raw !== null && !isUuid(raw)) return badRequest("That spreadsheet id isn't valid.");
  try {
    const threads = await listThreads(auth.supabase, auth.viewer.user.id, raw);
    return json({ threads, limit: chatRetention(auth.viewer.plan) });
  } catch (e) {
    return chatErrorResponse(e, "chats:list");
  }
}

/** POST /api/chats { datasetId?, messages }: save a new conversation. */
export async function POST(request: Request) {
  const auth = await authorize();
  if (!auth.ok) return auth.response;

  const parsed = createSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Send the conversation's messages to save it.");
  try {
    const thread = await createThread(auth.supabase, {
      ownerId: auth.viewer.user.id,
      plan: auth.viewer.plan,
      datasetId: parsed.data.datasetId ?? null,
      messages: parsed.data.messages,
    });
    return json({ thread }, 201);
  } catch (e) {
    return chatErrorResponse(e, "chats:create");
  }
}
