/**
 * Per-agent encrypted vault + share-to-agent pattern.
 *
 * Each agent identity gets its own encrypted namespace, separate from
 * any human vault: an agent token can only ever read items shared to
 * that agent, and no tool exposes human-vault items to agents. Sharing
 * is explicit and per item: the owner encrypts client-side with a fresh
 * item key, wraps that key for the agent AND wraps it again for owner
 * recovery, and uploads only ciphertext + wraps. The server cannot
 * decrypt, audit logs record item ids only (never labels/ciphertext); labels
 * are encrypted client-side too (labelCiphertext), never plaintext,
 * and revoking/expiring the agent token cuts access without touching
 * the owner's recovery path. See docs/CRYPTOGRAPHY.md and docs/MCP.md.
 */
import { audit } from "./audit";
import { newId } from "./crypto";
import { HttpError } from "./http";
import { store, type AgentVaultItem, type User } from "./store";

const MAX_CIPHERTEXT = 65_536;
export const MAX_AGENT_VAULT_ITEMS = 100;
const MAX_WRAP = 4_096;

export interface ShareToAgentInput {
  agentId: string; /** Label encrypted client-side with the item key; server-opaque. */ labelCiphertext: string; ciphertext: string; nonce: string;
  wrappedKeyForAgent: string; wrappedKeyForOwnerRecovery: string;
}

function requireBlob(value: string, field: string, max: number): string {
  if (typeof value !== "string" || !value.trim())
    throw new HttpError(400, `${field} is required (client-encrypted, opaque to the server)`, "bad_vault_item");
  if (value.length > max)
    throw new HttpError(413, `${field} exceeds ${max} characters`, "vault_item_too_large");
  return value;
}

/** Owner shares one encrypted item to one agent identity. */
export function shareToAgent(owner: User, input: ShareToAgentInput): AgentVaultItem {
  if (owner.role === "agent")
    throw new HttpError(403, "Agents cannot share into another agent's vault", "vault_forbidden");
  const agent = store.users.get(input.agentId);
  // Owner binding: only the admin who created the agent (or any admin)
  // may share into its vault. Others get the same 404 as a missing
  // agent — no existence leak, no dumping into someone else's agent.
  if (!agent || agent.role !== "agent" ||
      (owner.role !== "admin" && agent.createdById !== owner.id))
    throw new HttpError(404, "Agent not found", "not_found");
  const existing = [...store.agentVaultItems.values()].filter((i) => i.agentId === agent.id).length;
  if (existing >= MAX_AGENT_VAULT_ITEMS)
    throw new HttpError(413, `Agent vault is full (${MAX_AGENT_VAULT_ITEMS} items)`, "vault_full");
  const now = Date.now();
  const item: AgentVaultItem = {
    id: newId("av_"), agentId: agent.id, ownerId: owner.id,
    labelCiphertext: requireBlob(input.labelCiphertext, "labelCiphertext", 1_024),
    ciphertext: requireBlob(input.ciphertext, "ciphertext", MAX_CIPHERTEXT),
    nonce: requireBlob(input.nonce, "nonce", 256),
    wrappedKeyForAgent: requireBlob(input.wrappedKeyForAgent, "wrappedKeyForAgent", MAX_WRAP),
    // Owner recovery wrap is mandatory: sharing must never strand the
    // owner if the agent identity/token is lost or revoked.
    wrappedKeyForOwnerRecovery: requireBlob(
      input.wrappedKeyForOwnerRecovery, "wrappedKeyForOwnerRecovery", MAX_WRAP),
    createdAt: now, updatedAt: now,
  };
  store.agentVaultItems.set(item.id, item);
  audit(owner.id, "vault.shared_to_agent", `${item.id} agent=${agent.id}`);
  return item;
}

/** Metadata only — listing never returns ciphertext or wraps. */
export function listAgentVault(agentId: string) {
  return [...store.agentVaultItems.values()]
    .filter((i) => i.agentId === agentId)
    .map((i) => ({ id: i.id, labelCiphertext: i.labelCiphertext, ownerId: i.ownerId, createdAt: i.createdAt, updatedAt: i.updatedAt }));
}

/**
 * Agent reads its own item: ciphertext + agent wrap only. The owner
 * recovery wrap is never returned to the agent. Other agents (and the
 * human vault) get the same 404 as a missing item — no existence leak.
 */
export function getAgentVaultItem(agentId: string, itemId: string) {
  const item = store.agentVaultItems.get(itemId);
  if (!item || item.agentId !== agentId)
    throw new HttpError(404, "Vault item not found", "not_found");
  audit(agentId, "vault.agent_read", item.id);
  return {
    id: item.id, labelCiphertext: item.labelCiphertext, ciphertext: item.ciphertext,
    nonce: item.nonce, wrappedKeyForAgent: item.wrappedKeyForAgent,
  };
}

/** Owner recovery: only the sharing owner, only their recovery wrap. */
export function getOwnerRecoveryItem(ownerId: string, itemId: string) {
  const item = store.agentVaultItems.get(itemId);
  if (!item || item.ownerId !== ownerId)
    throw new HttpError(404, "Vault item not found", "not_found");
  audit(ownerId, "vault.owner_recovery_read", item.id);
  return {
    id: item.id, labelCiphertext: item.labelCiphertext, agentId: item.agentId,
    ciphertext: item.ciphertext, nonce: item.nonce,
    wrappedKeyForOwnerRecovery: item.wrappedKeyForOwnerRecovery,
  };
}

/** Owner unshares: deletes the agent's copy; audit keeps only the id. */
export function unshareFromAgent(ownerId: string, itemId: string): void {
  const item = store.agentVaultItems.get(itemId);
  if (!item || item.ownerId !== ownerId)
    throw new HttpError(404, "Vault item not found", "not_found");
  store.agentVaultItems.delete(itemId);
  audit(ownerId, "vault.unshared_from_agent", itemId);
}
