import { requireUser } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
import { createSkill, listSkills } from "@/lib/server/skills";
export function GET(req: Request) {
  try { return Response.json({ skills: listSkills(requireUser(req).id) }); }
  catch (e) { return jsonError(e); }
}
export async function POST(req: Request) {
  try {
    const u = requireUser(req);
    const b = await readJson<{ name: string; markdown: string }>(req);
    return Response.json({ skill: createSkill(u.id, b.name, b.markdown) });
  } catch (e) { return jsonError(e); }
}
