import { requireUser } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
import { addDocument, listDocuments } from "@/lib/server/kb";
export function GET(req: Request) {
  try { return Response.json({ documents: listDocuments(requireUser(req).id) }); }
  catch (e) { return jsonError(e); }
}
export async function POST(req: Request) {
  try {
    const u = requireUser(req);
    const b = await readJson<{ title: string; text: string; tags?: string[] }>(req);
    return Response.json({ document: addDocument(u.id, b.title, b.text, b.tags ?? []) });
  } catch (e) { return jsonError(e); }
}
