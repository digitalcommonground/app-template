import { requireUser } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
import { createPrompt, listPrompts } from "@/lib/server/prompts";
export function GET(req: Request) {
  try { return Response.json({ prompts: listPrompts(requireUser(req).id) }); }
  catch (e) { return jsonError(e); }
}
export async function POST(req: Request) {
  try {
    const u = requireUser(req);
    const b = await readJson<{ name: string; body: string }>(req);
    return Response.json({ prompt: createPrompt(u.id, b.name, b.body) });
  } catch (e) { return jsonError(e); }
}
