import { jsonError } from "@/lib/server/http";
import { authenticationOptions } from "@/lib/server/passkeys";
export async function POST(req: Request) {
  try { return Response.json(await authenticationOptions(req)); }
  catch (e) { return jsonError(e); }
}
