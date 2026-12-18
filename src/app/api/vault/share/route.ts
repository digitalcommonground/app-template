import { getOwnerRecoveryItem, shareToAgent, unshareFromAgent } from "@/lib/server/agentVault";
import { requireUser } from "@/lib/server/auth";
import { jsonError, readJson } from "@/lib/server/http";

/**
 * Share-to-agent: a signed-in owner uploads one client-encrypted item
 * (ciphertext + key wrapped for the agent + key wrapped for owner
 * recovery). Plaintext/passphrases never reach this route.
 */
export async function POST(req: Request) {
  try {
    const owner = requireUser(req);
    const b = await readJson<{
      agentId: string; labelCiphertext: string; ciphertext: string; nonce: string;
      wrappedKeyForAgent: string; wrappedKeyForOwnerRecovery: string;
    }>(req);
    const item = shareToAgent(owner, b);
    return Response.json({ id: item.id, agentId: item.agentId, createdAt: item.createdAt });
  } catch (e) { return jsonError(e); }
}

export async function DELETE(req: Request) {
  try {
    const owner = requireUser(req);
    const b = await readJson<{ itemId: string }>(req);
    unshareFromAgent(owner.id, b.itemId);
    return Response.json({ ok: true });
  } catch (e) { return jsonError(e); }
}

/** Owner recovery read: ciphertext + owner-recovery wrap, owner only. */
export async function GET(req: Request) {
  try {
    const owner = requireUser(req);
    const itemId = new URL(req.url).searchParams.get("itemId") ?? "";
    return Response.json(getOwnerRecoveryItem(owner.id, itemId));
  } catch (e) { return jsonError(e); }
}
