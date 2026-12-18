import { listAudit } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
export function GET(req: Request) {
  try { requireAdmin(req); return Response.json({ audit: listAudit() }); }
  catch (e) { return jsonError(e); }
}
