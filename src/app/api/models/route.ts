import { requireUser } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { availableModels, modelBadge } from "@/lib/server/models";
export function GET(req: Request) {
  try {
    requireUser(req);
    const q = new URL(req.url).searchParams;
    const models = availableModels({
      source: q.get("source") ?? undefined,
      freeOnly: q.get("freeOnly") === "true" ? true : undefined,
      localOnly: q.get("localOnly") === "true" ? true : undefined,
    });
    return Response.json({ models: models.map((m) => ({ ...m, baseUrl: undefined, requiresKey: undefined, badge: modelBadge(m) })) });
  } catch (e) { return jsonError(e); }
}
