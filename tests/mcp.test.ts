import { beforeEach, describe, expect, it } from "vitest";
import { register } from "@/lib/server/auth";
import { addDocument } from "@/lib/server/kb";
import { authenticateAgent, createAgent, handleMcp, revokeAgentToken } from "@/lib/server/mcp";
import { resetStore, store } from "@/lib/server/store";

beforeEach(() => resetStore());

function setup() {
  const { user: admin } = register("a@example.com", "long-password-1");
  const { agent, token, tokenRecord } = createAgent(admin, "kb-reader", "kb", ["kb:read"]);
  const req = new Request("http://localhost:3000/mcp", { method: "POST", headers: { authorization: `Bearer ${token}` } });
  const auth = authenticateAgent(req);
  return { admin, token, tokenRecord, agent: auth.agent, ctx: auth.ctx };
}

describe("agent MCP auth", () => {
  it("tokens are hashed at rest; raw token never stored", () => {
    const { token, tokenRecord } = setup();
    expect(tokenRecord.tokenHash).not.toContain(token);
    expect(JSON.stringify([...store.agentTokens.values()])).not.toContain(token);
  });
  it("missing/forged/revoked tokens are refused", () => {
    const { admin, token, tokenRecord } = setup();
    expect(() => authenticateAgent(new Request("http://x/mcp", { method: "POST" }))).toThrow(/agent token/);
    revokeAgentToken(admin, tokenRecord.id);
    const req = new Request("http://x/mcp", { method: "POST", headers: { authorization: `Bearer ${token}` } });
    expect(() => authenticateAgent(req)).toThrow(/agent token/);
  });
  it("initialize, tools/list scoped to namespace, tools/call runs + audits", () => {
    const { agent, ctx } = setup();
    addDocument(agent.id, "Guide", "BM25 knowledge base search document.");
    const init = handleMcp(ctx, agent, { jsonrpc: "2.0", id: 1, method: "initialize" }) as { result: { serverInfo: { name: string } } };
    expect(init.result.serverInfo.name).toContain("digitalcommonground");
    const list = handleMcp(ctx, agent, { id: 2, method: "tools/list" }) as { result: { tools: { name: string }[] } };
    expect(list.result.tools.map((t) => t.name)).toEqual(["kb_search"]);
    const call = handleMcp(ctx, agent, { id: 3, method: "tools/call", params: { name: "kb_search", arguments: { query: "BM25 search" } } }) as { result: { isError: boolean } };
    expect(call.result.isError).toBe(false);
    const denied = handleMcp(ctx, agent, { id: 4, method: "tools/call", params: { name: "echo", arguments: { text: "x" } } }) as { result: { isError: boolean } };
    expect(denied.result.isError).toBe(true);
    expect(store.audit.some((a) => a.action === "mcp.tools_call")).toBe(true);
  });
  it("unknown methods get a JSON-RPC error", () => {
    const { agent, ctx } = setup();
    const res = handleMcp(ctx, agent, { id: 9, method: "nope" }) as { error: { code: number } };
    expect(res.error.code).toBe(-32601);
  });
});
