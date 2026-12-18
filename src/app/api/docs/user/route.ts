import { requireUser } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { USER_DOCS } from "@/lib/server/userDocs";
// User docs: any signed-in user. Admin docs stay admin-only
// (/api/admin/docs); this route never returns operator content.
export function GET(req: Request) {
  try { requireUser(req); return Response.json({ docs: USER_DOCS }); }
  catch (e) { return jsonError(e); }
}
