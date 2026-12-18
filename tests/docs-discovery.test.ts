import { beforeEach, describe, expect, it } from "vitest";
import { register, sessionCookie } from "@/lib/server/auth";
import { llmsTxt, mcpDiscovery } from "@/lib/server/discovery";
import { resetStore } from "@/lib/server/store";
import { TOOLS } from "@/lib/server/tools";
import { GET as userDocs } from "@/app/api/docs/user/route";
import { GET as llmsRoute } from "@/app/llms.txt/route";
import { GET as mcpJsonRoute } from "@/app/.well-known/mcp.json/route";

beforeEach(() => resetStore());
const req = (path: string, cookie?: string) =>
  new Request(`https://app.example.org${path}`, { headers: cookie ? { cookie } : {} });
const cookieOf = (token: string) => sessionCookie(token, false).split(";")[0];

describe("user docs visibility", () => {
  it("anonymous 401, signed-in user 200, no admin content", async () => {
    register("admin@example.com", "long-password-1");
    const user = register("user@example.com", "long-password-2");
    const anon = userDocs(req("/api/docs/user"));
    expect(anon.status).toBe(401);
    expect(await anon.text()).not.toContain("threshold refusal");
    const ok = userDocs(req("/api/docs/user", cookieOf(user.sessionToken)));
    expect(ok.status).toBe(200);
    const body = await ok.text();
    expect(body).toContain("threshold refusal");
    expect(body).not.toContain("runbook"); // admin-only content stays out
  });
});

describe("agent discovery (llms.txt + .well-known/mcp.json)", () => {
  it("llms.txt is public plain text describing MCP, tools, and auth", async () => {
    const res = llmsRoute(req("/llms.txt"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const text = await res.text();
    expect(text).toContain("POST https://app.example.org/mcp");
    expect(text).toContain("Bearer token required");
    for (const t of TOOLS) expect(text).toContain(t.name);
    expect(text).toContain("admin-only");
  });
  it("mcp.json mirrors the tool registry with scopes and approval flags", async () => {
    const res = mcpJsonRoute(req("/.well-known/mcp.json"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.mcp.endpoint).toBe("https://app.example.org/mcp");
    expect(data.mcp.auth.type).toBe("bearer");
    expect(data.tools.map((t: { name: string }) => t.name)).toEqual(TOOLS.map((t) => t.name));
    const del = data.tools.find((t: { name: string }) => t.name === "note_delete");
    expect(del.requiresApproval).toBe(true);
    expect(del.requiredScope).toBe("kb:write");
    expect(del.inputSchema.required).toEqual(["documentId"]);
  });
  it("discovery contains no secrets or admin content", () => {
    const blob = llmsTxt("https://app.example.org") + JSON.stringify(mcpDiscovery("https://app.example.org"));
    expect(blob).not.toMatch(/dcg_agent_|SESSION_SECRET|API_KEY|runbook|rotate provider keys/i);
  });
});
