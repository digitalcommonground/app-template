import { requireUser } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
import { runTool, visibleTools } from "@/lib/server/tools";
export function GET(req: Request) {
  try {
    const u = requireUser(req);
    const ctx = { actorId: u.id, role: u.role, scopes: ["*"], namespace: "*" };
    return Response.json({ tools: visibleTools(ctx).map((t) => ({ name: t.name, description: t.description, namespace: t.namespace, requiresApproval: !!t.requiresApproval })) });
  } catch (e) { return jsonError(e); }
}
export async function POST(req: Request) {
  try {
    const u = requireUser(req);
    const b = await readJson<{ name: string; args?: Record<string, unknown> }>(req);
    const ctx = { actorId: u.id, role: u.role, scopes: ["*"], namespace: "*" };
    return Response.json(runTool(ctx, b.name, b.args ?? {}));
  } catch (e) { return jsonError(e); }
}
