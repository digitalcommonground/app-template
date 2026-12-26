import { beforeEach, describe, expect, it } from "vitest";
import { register } from "@/lib/server/auth";
import { chat } from "@/lib/server/chat";
import { cookieValue, readJson } from "@/lib/server/http";
import { addDocument } from "@/lib/server/kb";
import { createAgent, handleMcp } from "@/lib/server/mcp";
import { createPrompt, updatePrompt } from "@/lib/server/prompts";
import { createSkill, updateSkill } from "@/lib/server/skills";
import { resetStore } from "@/lib/server/store";
import { POST as mcpRoute } from "@/app/mcp/route";

beforeEach(() => resetStore());
const jsonReq = (body: string) => new Request("http://localhost:3000/x", { method: "POST", body });

describe("request parsing", () => {
  it("readJson refuses JSON that is not an object with a 400, not a 500", async () => {
    for (const body of ["null", "[]", "42", '"text"']) {
      await expect(readJson(jsonReq(body))).rejects.toMatchObject({ status: 400, code: "bad_json" });
    }
    await expect(readJson(jsonReq("{oops"))).rejects.toMatchObject({ status: 400 });
    await expect(readJson<{ a: number }>(jsonReq('{"a":1}'))).resolves.toEqual({ a: 1 });
  });
  it("a malformed cookie escape reads as no cookie instead of throwing", () => {
    const req = new Request("http://x/", { headers: { cookie: "dcg_session=%E0%A4%A; other=1" } });
    expect(cookieValue(req, "dcg_session")).toBeUndefined();
    expect(cookieValue(req, "other")).toBe("1");
  });
});

describe("domain input validation", () => {
  it("chat refuses a non-string message with 400", async () => {
    const { user } = register("a@example.com", "long-password-1");
    await expect(chat(user, { message: 42 as unknown as string })).rejects.toMatchObject({ status: 400 });
    await expect(chat(user, { message: "knowledge base", skillIds: "x" as unknown as string[] }))
      .rejects.toMatchObject({ status: 400 });
  });
  it("createAgent requires a name, a namespace and string scopes", () => {
    const { user: admin } = register("a@example.com", "long-password-1");
    expect(() => createAgent(admin, undefined as unknown as string, "kb", ["kb:read"])).toThrow(/name/);
    expect(() => createAgent(admin, "bot", "", ["kb:read"])).toThrow(/namespace/);
    expect(() => createAgent(admin, "bot", "kb", "kb:read" as unknown as string[])).toThrow(/scopes/);
    expect(createAgent(admin, "bot", "kb", ["kb:read"]).tokenRecord.scopes).toEqual(["kb:read"]);
  });
  it("KB tags must be a list of strings", () => {
    expect(() => addDocument("u1", "T", "text", "oops" as unknown as string[])).toThrow(/Tags/);
    expect(addDocument("u1", "T", "text", ["a"]).tags).toEqual(["a"]);
  });
  it("prompt and skill edits cannot blank required fields", () => {
    const p = createPrompt("u1", "Name", "Body");
    expect(() => updatePrompt("u1", p.id, { name: "  " })).toThrow(/empty/);
    expect(() => updatePrompt("u1", p.id, { body: "" })).toThrow(/empty/);
    expect(updatePrompt("u1", p.id, { name: " New " }).name).toBe("New");
    const s = createSkill("u1", "Skill", "# md");
    expect(() => updateSkill("u1", s.id, "")).toThrow(/empty/);
    expect(updateSkill("u1", s.id, "# v2").version).toBe(2);
  });
});

describe("MCP notifications", () => {
  it("notifications get no JSON-RPC reply and the route answers 202", async () => {
    const { user: admin } = register("a@example.com", "long-password-1");
    const { agent, token, tokenRecord } = createAgent(admin, "bot", "kb", ["kb:read"]);
    const ctx = { actorId: agent.id, role: "agent" as const, scopes: tokenRecord.scopes, namespace: tokenRecord.namespace };
    expect(handleMcp(ctx, agent, { jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
    const res = await mcpRoute(new Request("http://localhost:3000/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    }));
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("");
  });
});
