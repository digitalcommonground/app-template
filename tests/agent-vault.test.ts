import { beforeEach, describe, expect, it } from "vitest";
import {
  getAgentVaultItem, getOwnerRecoveryItem, listAgentVault, shareToAgent, unshareFromAgent,
} from "@/lib/server/agentVault";
import { register } from "@/lib/server/auth";
import { authenticateAgent, createAgent } from "@/lib/server/mcp";
import { resetStore, store } from "@/lib/server/store";
import { runTool, type ToolContext } from "@/lib/server/tools";

beforeEach(() => resetStore());

const blob = {
  labelCiphertext: "ZW5jcnlwdGVkLWxhYmVs", ciphertext: "Y2lwaGVydGV4dA==", nonce: "bm9uY2U=",
  wrappedKeyForAgent: "d3JhcC1mb3ItYWdlbnQ=", wrappedKeyForOwnerRecovery: "d3JhcC1mb3Itb3duZXI=",
};

function setup() {
  const { user: admin } = register("admin@example.com", "long-password-1");
  const { user: owner } = register("owner@example.com", "long-password-2");
  const a = createAgent(owner, "vault-reader", "vault", ["vault:read"]); // owner = creating admin (bound)
  const b = createAgent(admin, "other-agent", "vault", ["vault:read"]);
  return { admin, owner, a, b };
}

describe("per-agent vault + share-to-agent", () => {
  it("owner shares; agent reads ciphertext + agent wrap, never the recovery wrap", () => {
    const { owner, a } = setup();
    const item = shareToAgent(owner, { agentId: a.agent.id, ...blob });
    const got = getAgentVaultItem(a.agent.id, item.id);
    expect(got.ciphertext).toBe(blob.ciphertext);
    expect(got.wrappedKeyForAgent).toBe(blob.wrappedKeyForAgent);
    expect(JSON.stringify(got)).not.toContain(blob.wrappedKeyForOwnerRecovery);
    expect(listAgentVault(a.agent.id).map((i) => i.id)).toEqual([item.id]);
    expect(JSON.stringify(listAgentVault(a.agent.id))).not.toContain(blob.ciphertext);
  });

  it("isolation: another agent and non-owner get 404; owner recovery works", () => {
    const { owner, a, b } = setup();
    const item = shareToAgent(owner, { agentId: a.agent.id, ...blob });
    expect(() => getAgentVaultItem(b.agent.id, item.id)).toThrow(/not found/);
    expect(listAgentVault(b.agent.id)).toEqual([]);
    expect(() => getOwnerRecoveryItem(b.agent.id, item.id)).toThrow(/not found/);
    const recovery = getOwnerRecoveryItem(owner.id, item.id);
    expect(recovery.wrappedKeyForOwnerRecovery).toBe(blob.wrappedKeyForOwnerRecovery);
    expect(JSON.stringify(recovery)).not.toContain(blob.wrappedKeyForAgent);
  });

  it("recovery wrap is mandatory; agents cannot share; oversized rejected", () => {
    const { owner, a, b } = setup();
    expect(() => shareToAgent(owner, { agentId: a.agent.id, ...blob, wrappedKeyForOwnerRecovery: "" }))
      .toThrow(/wrappedKeyForOwnerRecovery/);
    expect(() => shareToAgent(a.agent, { agentId: b.agent.id, ...blob })).toThrow(/Agents cannot share/);
    expect(() => shareToAgent(owner, { agentId: a.agent.id, ...blob, ciphertext: "x".repeat(65_537) }))
      .toThrow(/exceeds/);
    expect(() => shareToAgent(owner, { agentId: owner.id, ...blob })).toThrow(/Agent not found/);
  });

  it("audit records ids only — no label ciphertext, ciphertext, or wraps", () => {
    const { owner, a } = setup();
    const item = shareToAgent(owner, { agentId: a.agent.id, ...blob });
    getAgentVaultItem(a.agent.id, item.id);
    const auditBlob = JSON.stringify(store.audit);
    expect(auditBlob).toContain("vault.shared_to_agent");
    expect(auditBlob).not.toContain(blob.ciphertext);
    expect(auditBlob).not.toContain(blob.labelCiphertext);
    expect(auditBlob).not.toContain(blob.wrappedKeyForAgent);
  });

  it("vault tools are scope/namespace gated; unshare cuts access", () => {
    const { owner, a } = setup();
    const item = shareToAgent(owner, { agentId: a.agent.id, ...blob });
    const ctx: ToolContext = { actorId: a.agent.id, role: "agent", scopes: ["vault:read"], namespace: "vault" };
    expect(runTool(ctx, "vault_list", {}).status).toBe("ok");
    const got = runTool(ctx, "vault_get", { itemId: item.id });
    expect(got.status).toBe("ok");
    const kbCtx: ToolContext = { ...ctx, scopes: ["kb:read"], namespace: "kb" };
    expect(() => runTool(kbCtx, "vault_get", { itemId: item.id })).toThrow(/outside your scope/);
    unshareFromAgent(owner.id, item.id);
    expect(() => getAgentVaultItem(a.agent.id, item.id)).toThrow(/not found/);
  });
});

describe("agent owner binding + item cap (review M1/M2)", () => {
  it("creating admin is recorded; non-owner non-admin cannot share (404), admin can", () => {
    const { admin, owner, a } = setup();
    expect(a.agent.createdById).toBe(owner.id);
    const stranger = register("stranger@example.com", "long-password-9").user;
    expect(() => shareToAgent(stranger, { agentId: a.agent.id, ...blob })).toThrow(/Agent not found/);
    expect(shareToAgent(admin, { agentId: a.agent.id, ...blob }).agentId).toBe(a.agent.id);
    expect(shareToAgent(owner, { agentId: a.agent.id, ...blob }).agentId).toBe(a.agent.id);
  });
  it("per-agent item cap is enforced", async () => {
    const { MAX_AGENT_VAULT_ITEMS } = await import("@/lib/server/agentVault");
    const { owner, a } = setup();
    for (let i = 0; i < MAX_AGENT_VAULT_ITEMS; i++)
      shareToAgent(owner, { agentId: a.agent.id, ...blob });
    expect(() => shareToAgent(owner, { agentId: a.agent.id, ...blob })).toThrow(/full/);
  });
  it("label is ciphertext-only: list/get return labelCiphertext, no plaintext field", () => {
    const { owner, a } = setup();
    const item = shareToAgent(owner, { agentId: a.agent.id, ...blob });
    expect(item.labelCiphertext).toBe(blob.labelCiphertext);
    expect(JSON.stringify(listAgentVault(a.agent.id))).not.toContain("shared note");
    expect(getAgentVaultItem(a.agent.id, item.id).labelCiphertext).toBe(blob.labelCiphertext);
  });
});

describe("agent token expiry", () => {
  it("tokens expire by default and expired tokens are refused", () => {
    const { admin } = setup();
    const { token, tokenRecord } = createAgent(admin, "short-lived", "kb", ["kb:read"], { ttlDays: 1 });
    expect(tokenRecord.expiresAt).toBeGreaterThan(Date.now());
    const req = () => new Request("http://x/mcp", { method: "POST", headers: { authorization: `Bearer ${token}` } });
    expect(authenticateAgent(req()).agent.id).toBe(tokenRecord.agentId);
    tokenRecord.expiresAt = Date.now() - 1;
    expect(() => authenticateAgent(req())).toThrow(/agent token/);
  });
  it("ttlDays is bounded", () => {
    const { admin } = setup();
    expect(() => createAgent(admin, "x", "kb", [], { ttlDays: 0 })).toThrow(/ttlDays/);
    expect(() => createAgent(admin, "x", "kb", [], { ttlDays: 10_000 })).toThrow(/ttlDays/);
  });
});

describe("vault share API route", () => {
  it("owner shares + recovers via HTTP; anonymous and other users cannot", async () => {
    const { POST, GET } = await import("@/app/api/vault/share/route");
    const { sessionCookie } = await import("@/lib/server/auth");
    const adminReg = register("route-admin@example.com", "long-password-1"); const { user: admin } = adminReg;
    const owner = register("route-owner@example.com", "long-password-2");
    const other = register("route-other@example.com", "long-password-3");
    const agent = createAgent(admin, "route-agent", "vault", ["vault:read"]);
    const cookie = (t: string) => sessionCookie(t, false).split(";")[0];
    const post = (c?: string) => POST(new Request("https://app.example.org/api/vault/share", {
      method: "POST", headers: { "content-type": "application/json", ...(c ? { cookie: c } : {}) },
      body: JSON.stringify({ agentId: agent.agent.id, ...blob }),
    }));
    expect((await post()).status).toBe(401);
    expect((await post(cookie(owner.sessionToken))).status).toBe(404); // non-owner binding
    const created = await post(cookie(adminReg.sessionToken));
    expect(created.status).toBe(200);
    const { id } = await created.json();
    const get = (c: string) => GET(new Request(
      `https://app.example.org/api/vault/share?itemId=${id}`, { headers: { cookie: c } }));
    const recovery = await get(cookie(adminReg.sessionToken));
    expect(recovery.status).toBe(200);
    expect((await recovery.json()).wrappedKeyForOwnerRecovery).toBe(blob.wrappedKeyForOwnerRecovery);
    expect((await get(cookie(other.sessionToken))).status).toBe(404);
  });
});
