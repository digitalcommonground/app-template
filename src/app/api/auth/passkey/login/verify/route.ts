import { publicUser, sessionCookie } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
import { finishAuthentication } from "@/lib/server/passkeys";
export async function POST(req: Request) {
  try {
    const b = await readJson<{ challengeId: string; response: never }>(req);
    const { user, sessionToken } = await finishAuthentication(req, b.challengeId, b.response);
    return Response.json({ user: publicUser(user) }, { headers: { "set-cookie": sessionCookie(sessionToken, req.url.startsWith("https")) } });
  } catch (e) { return jsonError(e); }
}
