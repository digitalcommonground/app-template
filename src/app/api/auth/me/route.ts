import { publicUser, requireUser } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { listPasskeys } from "@/lib/server/passkeys";
export function GET(req: Request) {
  try { const u = requireUser(req); return Response.json({ user: publicUser(u), passkeys: listPasskeys(u.id) }); }
  catch (e) { return jsonError(e); }
}
