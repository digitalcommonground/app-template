/**
 * Authenticated MCP for agents: POST /mcp, Streamable-HTTP style
 * JSON-RPC (hand-rolled, no framework). Humans sign in with
 * passkey/password; agents are users with role "agent" plus scoped,
 * revocable tokens hashed at rest. Tools are namespaced per agent.
 * Roadmap: A2A agent-card discovery can sit in front of this endpoint
 * (capabilities + auth), with MCP inside/after discovery.
 */
import { audit } from "./audit";
import { hashToken, newId, newToken } from "./crypto";
import { HttpError } from "./http";
import { store, type AgentToken, type User } from "./store";
import { runTool, visibleTools, type ToolContext } from "./tools";

export const DEFAULT_AGENT_TOKEN_TTL_DAYS = 90;
export const MAX_AGENT_TOKEN_TTL_DAYS = 365;

/**
 * Agent identities are separate from humans, one per purpose, with
 * scoped, expiring, revocable tokens (docs/MCP.md). Expiry is
 * mandatory: a forgotten agent token must die on its own.
 */
export function createAgent(
  admin: User, name: string, namespace: string, scopes: string[],
  opts: { ttlDays?: number } = {},
): { agent: User; token: string; tokenRecord: AgentToken } {
  if (typeof name !== "string" || !name.trim())
    throw new HttpError(400, "Agent name is required", "bad_input");
  if (typeof namespace !== "string" || !namespace.trim())
    throw new HttpError(400, "Agent namespace is required", "bad_input");
  if (!Array.isArray(scopes) || !scopes.every((s) => typeof s === "string" && s.trim()))
    throw new HttpError(400, "Agent scopes must be a list of strings", "bad_input");
  const ttlDays = opts.ttlDays ?? DEFAULT_AGENT_TOKEN_TTL_DAYS;
  if (!Number.isFinite(ttlDays) || ttlDays < 1 || ttlDays > MAX_AGENT_TOKEN_TTL_DAYS)
    throw new HttpError(400, `ttlDays must be 1..${MAX_AGENT_TOKEN_TTL_DAYS}`, "bad_ttl");
  const agent: User = {
    id: newId("agt_"), email: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}@agents.invalid`,
    name, role: "agent", passwordHash: null, createdAt: Date.now(), createdById: admin.id,
  };
  store.users.set(agent.id, agent);
  const token = `dcg_agent_${newToken()}`;
  const tokenRecord: AgentToken = {
    id: newId("tok_"), agentId: agent.id, name, tokenHash: hashToken(token),
    scopes, namespace, revoked: false, createdAt: Date.now(),
    expiresAt: Date.now() + ttlDays * 24 * 60 * 60 * 1000,
  };
  store.agentTokens.set(tokenRecord.id, tokenRecord);
  audit(admin.id, "mcp.agent_created", `${agent.id} ns=${namespace} scopes=${scopes.join(",")}`);
  return { agent, token, tokenRecord }; // raw token shown once, never stored
}
export function revokeAgentToken(admin: User, tokenId: string): void {
  const t = store.agentTokens.get(tokenId);
  if (!t) throw new HttpError(404, "Token not found", "not_found");
  t.revoked = true;
  audit(admin.id, "mcp.token_revoked", tokenId);
}
export function authenticateAgent(req: Request): { agent: User; ctx: ToolContext } {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const record = token
    ? [...store.agentTokens.values()].find(
        (t) => t.tokenHash === hashToken(token) && !t.revoked && t.expiresAt > Date.now())
    : undefined;
  const agent = record ? store.users.get(record.agentId) : undefined;
  if (!record || !agent || agent.role !== "agent") {
    audit("anonymous", "mcp.auth_failed");
    throw new HttpError(401, "Valid agent token required", "unauthenticated");
  }
  return { agent, ctx: { actorId: agent.id, role: "agent", scopes: record.scopes, namespace: record.namespace } };
}

interface JsonRpc { jsonrpc?: string; id?: unknown; method?: string; params?: Record<string, unknown> }
const rpcResult = (id: unknown, result: unknown) => ({ jsonrpc: "2.0", id: id ?? null, result });
const rpcError = (id: unknown, code: number, message: string) =>
  ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/**
 * Pure handler (testable without HTTP): initialize, tools/list, tools/call, ping.
 * JSON-RPC notifications (no `id`, e.g. `notifications/initialized`,
 * which MCP clients send right after `initialize`) get no response:
 * this returns null and the route answers 202 with an empty body.
 */
export function handleMcp(ctx: ToolContext, agent: User, body: JsonRpc): unknown {
  if (body.id === undefined && typeof body.method === "string" && body.method.startsWith("notifications/"))
    return null;
  const id = body.id ?? null;
  switch (body.method) {
    case "initialize":
      audit(agent.id, "mcp.initialize");
      return rpcResult(id, {
        protocolVersion: "2025-03-26",
        serverInfo: { name: "digitalcommonground-app-template", version: "0.1.0" },
        capabilities: { tools: {} },
      });
    case "ping":
      return rpcResult(id, {});
    case "tools/list":
      return rpcResult(id, {
        tools: visibleTools(ctx).map((t) => ({
          name: t.name, description: t.description, inputSchema: t.inputSchema,
        })),
      });
    case "tools/call": {
      const name = String(body.params?.name ?? "");
      const args = (body.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const result = runTool(ctx, name, args);
        audit(agent.id, "mcp.tools_call", name);
        return rpcResult(id, {
          content: [{ type: "text", text: JSON.stringify(result) }],
          isError: false,
        });
      } catch (e) {
        const message = e instanceof Error ? e.message : "Tool failed";
        audit(agent.id, "mcp.tools_call_denied", name);
        return rpcResult(id, { content: [{ type: "text", text: message }], isError: true });
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${body.method ?? ""}`);
  }
}
