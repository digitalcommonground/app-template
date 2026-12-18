import { requireUser } from "@/lib/server/auth";
import { jsonError } from "@/lib/server/http";
import { searchKb } from "@/lib/server/kb";
export function GET(req: Request) {
  try {
    const u = requireUser(req);
    const q = new URL(req.url).searchParams.get("q") ?? "";
    return Response.json({ hits: searchKb(u.id, q).map((h) => ({ sourceId: h.chunk.id, title: h.chunk.title, text: h.chunk.text, score: h.score })) });
  } catch (e) { return jsonError(e); }
}
