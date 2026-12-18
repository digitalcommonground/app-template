import { logout, SESSION_COOKIE } from "@/lib/server/auth";
import { cookieValue } from "@/lib/server/http";
export function POST(req: Request) {
  logout(cookieValue(req, SESSION_COOKIE));
  return Response.json({ ok: true }, { headers: { "set-cookie": `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` } });
}
