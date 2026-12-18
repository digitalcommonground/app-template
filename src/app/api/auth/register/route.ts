import { publicUser, register, sessionCookie } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
export async function POST(req: Request) {
  try {
    const b = await readJson<{ email: string; password: string; name?: string }>(req);
    const { user, sessionToken } = register(b.email ?? "", b.password ?? "", b.name);
    return Response.json({ user: publicUser(user) }, { headers: { "set-cookie": sessionCookie(sessionToken, req.url.startsWith("https")) } });
  } catch (e) { return jsonError(e); }
}
