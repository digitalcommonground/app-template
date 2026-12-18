import { requireUser } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
import { deletePrompt, updatePrompt } from "@/lib/server/prompts";
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const u = requireUser(req);
    const b = await readJson<{ name?: string; body?: string }>(req);
    return Response.json({ prompt: updatePrompt(u.id, (await ctx.params).id, b) });
  } catch (e) { return jsonError(e); }
}
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try { deletePrompt(requireUser(req).id, (await ctx.params).id); return Response.json({ ok: true }); }
  catch (e) { return jsonError(e); }
}
