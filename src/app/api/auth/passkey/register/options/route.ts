import { requireUser } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { registrationOptions } from "@/lib/server/passkeys";
export async function POST(req: Request) {
  try { return Response.json(await registrationOptions(requireUser(req), req)); }
  catch (e) { return jsonError(e); }
}
