import { z } from "zod";
import { authorize, badRequest, json, readJson } from "@/lib/data/http";
import { chatErrorResponse } from "@/lib/chats/respond";
import { deleteThread, getThread, updateThread } from "@/lib/chats/store";

const updateSchema = z
  .object({
    messages: z.array(z.unknown()).min(1).max(200).optional(),
    title: z.string().trim().min(1).max(200).optional(),
  })
  .refine((v) => v.messages !== undefined || v.title !== undefined, { message: "Nothing to update." });

/** GET /api/chats/[id]: one saved conversation with its messages. */
export async function GET(_request: Request, ctx: RouteContext<"/api/chats/[id]">) {
  const { id } = await ctx.params;
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  try {
    return json({ thread: await getThread(auth.supabase, auth.viewer.user.id, id) });
  } catch (e) {
    return chatErrorResponse(e, "chats:get");
  }
}

/** PUT /api/chats/[id] { messages?, title? }: replace the messages and/or rename. */
export async function PUT(request: Request, ctx: RouteContext<"/api/chats/[id]">) {
  const { id } = await ctx.params;
  const auth = await authorize();
  if (!auth.ok) return auth.response;

  const parsed = updateSchema.safeParse(await readJson(request));
  if (!parsed.success) return badRequest("Send the messages to save and/or a new title.");
  try {
    const thread = await updateThread(auth.supabase, {
      ownerId: auth.viewer.user.id,
      id,
      messages: parsed.data.messages,
      title: parsed.data.title,
    });
    return json({ thread });
  } catch (e) {
    return chatErrorResponse(e, "chats:update");
  }
}

/** DELETE /api/chats/[id] */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/chats/[id]">) {
  const { id } = await ctx.params;
  const auth = await authorize();
  if (!auth.ok) return auth.response;
  try {
    await deleteThread(auth.supabase, auth.viewer.user.id, id);
    return json({ ok: true });
  } catch (e) {
    return chatErrorResponse(e, "chats:delete");
  }
}
