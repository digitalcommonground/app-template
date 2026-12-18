import { requireUser } from "@/lib/server/auth";
import { config } from "@/lib/server/config";
import { jsonError } from "@/lib/server/http";
import { availableModels, modelBadge } from "@/lib/server/models";
import { withTimeout } from "@/lib/server/timeouts";

export async function GET(req: Request) {
  try {
    requireUser(req);
    const q = new URL(req.url).searchParams;
    // Bounded (models-hang lesson): in a real app this read hits the DB
    // and/or providers on cold start. Never await it unbounded — fail
    // fast with 504 so the picker shows an error + Retry, not a spinner.
    const models = await withTimeout("Model catalog", config.modelsTimeoutMs, async () =>
      availableModels({
        source: q.get("source") ?? undefined,
        freeOnly: q.get("freeOnly") === "true" ? true : undefined,
        localOnly: q.get("localOnly") === "true" ? true : undefined,
      }),
    );
    return Response.json({ models: models.map((m) => ({ ...m, baseUrl: undefined, requiresKey: undefined, badge: modelBadge(m) })) });
  } catch (e) { return jsonError(e); }
}
