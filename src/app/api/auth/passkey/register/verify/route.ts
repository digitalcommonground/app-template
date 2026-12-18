import { requireUser } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
import { finishRegistration } from "@/lib/server/passkeys";
export async function POST(req: Request) {
  try {
    const b = await readJson<{ challengeId: string; response: never; name?: string }>(req);
    return Response.json(await finishRegistration(requireUser(req), req, b.challengeId, b.response, b.name));
  } catch (e) { return jsonError(e); }
}
