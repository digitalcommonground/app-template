import { requireAdmin } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";
import { createAgent, revokeAgentToken } from "@/lib/server/mcp";
export async function POST(req: Request) {
  try {
    const admin = requireAdmin(req);
    const b = await readJson<{ name: string; namespace: string; scopes: string[]; ttlDays?: number }>(req);
    const { agent, token, tokenRecord } = createAgent(admin, b.name, b.namespace, b.scopes ?? [], { ttlDays: b.ttlDays });
    return Response.json({ agent: { id: agent.id, name: agent.name }, token, tokenId: tokenRecord.id, expiresAt: new Date(tokenRecord.expiresAt).toISOString() });
  } catch (e) { return jsonError(e); }
}
export async function DELETE(req: Request) {
  try {
    const admin = requireAdmin(req);
    const b = await readJson<{ tokenId: string }>(req);
    revokeAgentToken(admin, b.tokenId);
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}
