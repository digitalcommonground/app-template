/**
 * Tool-calling abstraction: small, well-scoped tools, least privilege.
 * Deterministic tools for computation/lookup; the model only proposes a
 * call — code decides permission, approval, and audit.
 */
import { audit } from "./audit";
import { newId } from "./crypto";
import { HttpError } from "./http";
import { getAgentVaultItem, listAgentVault } from "./agentVault";
import { searchKb } from "./kb";
import { store, type Role } from "./store";

export interface ToolContext { actorId: string; role: Role; scopes: string[]; namespace: string }
export interface ToolDef {
  name: string; description: string; namespace: string;
  requiredScope: string; requiresApproval?: boolean;
  inputSchema: Record<string, unknown>;
  run: (ctx: ToolContext, args: Record<string, unknown>) => unknown;
}

export const TOOLS: ToolDef[] = [
  {
    name: "kb_search", namespace: "kb", requiredScope: "kb:read",
    description: "Search the knowledge base (BM25). Returns labeled chunks with source IDs.",
    inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
    run: (ctx, args) => searchKb(ctx.actorId, String(args.query ?? ""))
      .map((h) => ({ sourceId: h.chunk.id, title: h.chunk.title, text: h.chunk.text, score: h.score })),
  },
  {
    name: "echo", namespace: "util", requiredScope: "util:run",
    description: "Echo text back (deterministic demo tool).",
    inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
    run: (_ctx, args) => ({ text: String(args.text ?? "") }),
  },
  {
    name: "vault_list", namespace: "vault", requiredScope: "vault:read",
    description: "List metadata of encrypted items shared to this agent. Ciphertext is fetched per item with vault_get; the human vault is never exposed.",
    inputSchema: { type: "object", properties: {} },
    run: (ctx) => ({ items: listAgentVault(ctx.actorId) }),
  },
  {
    name: "vault_get", namespace: "vault", requiredScope: "vault:read",
    description: "Fetch one item shared to this agent: ciphertext + nonce + key wrapped for this agent. Decrypt client-side; the owner recovery wrap is never returned.",
    inputSchema: { type: "object", properties: { itemId: { type: "string" } }, required: ["itemId"] },
    run: (ctx, args) => getAgentVaultItem(ctx.actorId, String(args.itemId ?? "")),
  },
  {
    name: "note_delete", namespace: "kb", requiredScope: "kb:write", requiresApproval: true,
    description: "Delete a knowledge-base document. Destructive: requires human approval.",
    inputSchema: { type: "object", properties: { documentId: { type: "string" } }, required: ["documentId"] },
    run: (ctx, args) => {
      const doc = store.kbDocuments.get(String(args.documentId));
      if (!doc || doc.ownerId !== ctx.actorId) throw new HttpError(404, "Document not found", "not_found");
      store.kbDocuments.delete(doc.id);
      store.kbChunks = store.kbChunks.filter((c) => c.documentId !== doc.id);
      return { deleted: doc.id };
    },
  },
];

export function visibleTools(ctx: ToolContext): ToolDef[] {
  return TOOLS.filter((t) =>
    (ctx.namespace === "*" || t.namespace === ctx.namespace) &&
    (ctx.role === "admin" || ctx.scopes.includes(t.requiredScope) || ctx.scopes.includes("*")));
}

export type ToolResult =
  | { status: "ok"; output: unknown }
  | { status: "pending_approval"; approvalId: string };

/** Order-insensitive deep equality for JSON-shaped tool arguments. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.keys(value as Record<string, unknown>).sort()
      .map((k) => [k, canonical((value as Record<string, unknown>)[k])]));
  return value;
}
function sameArgs(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

/** Permission gate → approval seam → run → audit. Every attempt logged. */
export function runTool(ctx: ToolContext, name: string, args: Record<string, unknown>, approvedApprovalId?: string): ToolResult {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) throw new HttpError(404, `Unknown tool ${name}`, "unknown_tool");
  const allowed = (ctx.namespace === "*" || tool.namespace === ctx.namespace) &&
    (ctx.role === "admin" || ctx.scopes.includes(tool.requiredScope) || ctx.scopes.includes("*"));
  if (!allowed) {
    audit(ctx.actorId, "tool.denied", name);
    throw new HttpError(403, `Tool ${name} is outside your scope/namespace`, "tool_forbidden");
  }
  if (tool.requiresApproval && ctx.role !== "admin") {
    const approval = approvedApprovalId ? store.approvals.get(approvedApprovalId) : undefined;
    // An approval is the human's signature on one exact action: it is
    // bound to the requesting actor, the tool and the exact arguments,
    // and it is consumed on use so it cannot be replayed.
    if (approval && approval.status === "approved" && approval.tool === name &&
        approval.actorId === ctx.actorId && sameArgs(approval.args, args)) {
      approval.status = "used";
    } else {
      const pending = { id: newId("apr_"), tool: name, actorId: ctx.actorId, args, status: "pending" as const, createdAt: Date.now() };
      store.approvals.set(pending.id, pending);
      audit(ctx.actorId, "tool.pending_approval", name);
      return { status: "pending_approval", approvalId: pending.id };
    }
  }
  const output = tool.run(ctx, args);
  audit(ctx.actorId, "tool.run", name);
  return { status: "ok", output };
}

/** Human approval seam: an admin approves/denies a pending tool call. */
export function decideApproval(adminId: string, approvalId: string, approve: boolean) {
  const a = store.approvals.get(approvalId);
  if (!a || a.status !== "pending") throw new HttpError(404, "Approval not found or already decided", "not_found");
  a.status = approve ? "approved" : "denied";
  audit(adminId, approve ? "tool.approved" : "tool.approval_denied", a.tool);
  return a;
}
