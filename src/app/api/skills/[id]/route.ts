import { requireUser } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
import { deleteSkill, updateSkill } from "@/lib/server/skills";
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const u = requireUser(req);
    const b = await readJson<{ markdown: string }>(req);
    return Response.json({ skill: updateSkill(u.id, (await ctx.params).id, b.markdown) });
  } catch (e) { return jsonError(e); }
}
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try { deleteSkill(requireUser(req).id, (await ctx.params).id); return Response.json({ ok: true }); }
  catch (e) { return jsonError(e); }
}
