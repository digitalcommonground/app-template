import { ADMIN_DOCS } from "@/lib/server/adminDocs";
import { requireAdmin } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
// Server-side role check before any admin content is read or returned.
export function GET(req: Request) {
  try { requireAdmin(req); return Response.json({ docs: ADMIN_DOCS }); }
  catch (e) { return jsonError(e); }
}
