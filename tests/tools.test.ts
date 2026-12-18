import { beforeEach, describe, expect, it } from "vitest";
import { addDocument } from "@/lib/server/kb";
import { resetStore, store } from "@/lib/server/store";
import { decideApproval, runTool, visibleTools, type ToolContext } from "@/lib/server/tools";

beforeEach(() => resetStore());
const admin: ToolContext = { actorId: "admin1", role: "admin", scopes: ["*"], namespace: "*" };
const agent: ToolContext = { actorId: "agt1", role: "agent", scopes: ["kb:read"], namespace: "kb" };

describe("tool gating", () => {
  it("namespace + scope limit visibility (least privilege)", () => {
    expect(visibleTools(agent).map((t) => t.name)).toEqual(["kb_search"]);
    expect(visibleTools(admin).length).toBeGreaterThan(1);
  });
  it("out-of-scope tool call is denied and audit-logged", () => {
    expect(() => runTool(agent, "echo", { text: "hi" })).toThrow(/outside your scope/);
    expect(store.audit.some((a) => a.action === "tool.denied")).toBe(true);
  });
  it("destructive tool needs human approval, then runs", () => {
    const doc = addDocument("agt1", "Doc", "some text here");
    const writer: ToolContext = { actorId: "agt1", role: "agent", scopes: ["kb:write"], namespace: "kb" };
    const pending = runTool(writer, "note_delete", { documentId: doc.id });
    expect(pending.status).toBe("pending_approval");
    if (pending.status !== "pending_approval") throw new Error("expected pending");
    decideApproval("admin1", pending.approvalId, true);
    const done = runTool(writer, "note_delete", { documentId: doc.id }, pending.approvalId);
    expect(done.status).toBe("ok");
    expect(store.audit.some((a) => a.action === "tool.run")).toBe(true);
  });
});
