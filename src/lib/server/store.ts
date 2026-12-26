/**
 * Data layer seam. In-memory implementation for dev/tests and zero-setup
 * local runs; replace with Neon Postgres behind this same shape for
 * production (docs/DEPLOY.md §1). Nothing else in the codebase keeps state.
 */
export type Role = "admin" | "user" | "agent";
export interface User { id: string; email: string; name: string; role: Role; passwordHash: string | null; createdAt: number; /** Agent identities only: admin who created (owns) this agent. */ createdById?: string | null }
export interface Session { tokenHash: string; userId: string; expiresAt: number }
export interface Passkey { id: string; userId: string; publicKey: string; counter: number; transports: string[]; name: string; createdAt: number }
export interface Challenge { id: string; kind: "register" | "login"; challenge: string; userId: string | null; expiresAt: number }
export interface PromptPreset { id: string; ownerId: string; name: string; body: string; createdAt: number; updatedAt: number }
export interface Skill { id: string; ownerId: string; name: string; markdown: string; version: number; history: { version: number; markdown: string; at: number }[] }
export interface KbDocument { id: string; ownerId: string; title: string; tags: string[]; createdAt: number }
export interface KbChunk { id: string; documentId: string; ownerId: string; title: string; text: string; tags: string[] }
export interface AgentToken { id: string; agentId: string; name: string; tokenHash: string; scopes: string[]; namespace: string; revoked: boolean; createdAt: number; expiresAt: number }
/**
 * Per-agent vault item (share-to-agent pattern, docs/CRYPTOGRAPHY.md):
 * the server stores ONLY opaque ciphertext + wrapped keys. The item key
 * is wrapped twice — once for the agent, once for owner recovery — so
 * the owner can always recover what they shared, and the agent's
 * namespace is unreachable from the human vault (and vice versa).
 * Plaintext and unwrapped keys never reach the server.
 */
export interface AgentVaultItem {
  id: string; agentId: string; ownerId: string; /** Client-encrypted label; opaque to server, never plaintext. */ labelCiphertext: string;
  ciphertext: string; nonce: string;
  wrappedKeyForAgent: string; wrappedKeyForOwnerRecovery: string;
  createdAt: number; updatedAt: number;
}
export interface AuditEntry { id: string; at: number; actorId: string; action: string; detail: string }
export interface Approval { id: string; tool: string; actorId: string; args: Record<string, unknown>; status: "pending" | "approved" | "denied" | "used"; createdAt: number }

export interface Store {
  users: Map<string, User>; sessions: Map<string, Session>;
  passkeys: Map<string, Passkey>; challenges: Map<string, Challenge>;
  prompts: Map<string, PromptPreset>; skills: Map<string, Skill>;
  kbDocuments: Map<string, KbDocument>; kbChunks: KbChunk[];
  agentTokens: Map<string, AgentToken>; agentVaultItems: Map<string, AgentVaultItem>;
  audit: AuditEntry[];
  approvals: Map<string, Approval>;
  usage: { userId: string; at: number; tokens: number; costUsd: number }[];
  thresholdMisses: { query: string; topScore: number; at: number }[];
}

function fresh(): Store {
  return {
    users: new Map(), sessions: new Map(), passkeys: new Map(),
    challenges: new Map(), prompts: new Map(), skills: new Map(),
    kbDocuments: new Map(), kbChunks: [], agentTokens: new Map(), agentVaultItems: new Map(),
    audit: [], approvals: new Map(), usage: [], thresholdMisses: [],
  };
}

const g = globalThis as unknown as { __dcgStore?: Store };
export const store: Store = (g.__dcgStore ??= fresh());
/** Tests only: reset all state. */
export function resetStore(): void { Object.assign(store, fresh()); }
