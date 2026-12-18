import { login, publicUser, sessionCookie } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
export async function POST(req: Request) {
  try {
    const b = await readJson<{ email: string; password: string }>(req);
    const { user, sessionToken } = login(b.email ?? "", b.password ?? "");
    return Response.json({ user: publicUser(user) }, { headers: { "set-cookie": sessionCookie(sessionToken, req.url.startsWith("https")) } });
  } catch (e) { return jsonError(e); }
}
