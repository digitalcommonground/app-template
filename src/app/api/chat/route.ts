import { requireUser } from "@/lib/server/auth";
import { chat, type ChatInput } from "@/lib/server/chat";
import { jsonError, readJson } from "@/lib/server/http";
export async function POST(req: Request) {
  try {
    const u = requireUser(req);
    return Response.json(await chat(u, await readJson<ChatInput>(req)));
  } catch (e) { return jsonError(e); }
}
