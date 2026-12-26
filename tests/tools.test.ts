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
  it("an approval is bound to actor + exact args and is single-use", () => {
    const writer: ToolContext = { actorId: "agt1", role: "agent", scopes: ["kb:write"], namespace: "kb" };
    const other: ToolContext = { actorId: "agt2", role: "agent", scopes: ["kb:write"], namespace: "kb" };
    const mine = addDocument("agt1", "Mine", "some text here");
    const another = addDocument("agt1", "Another", "more text here");
    const theirs = addDocument("agt2", "Theirs", "other text here");
    const pending = runTool(writer, "note_delete", { documentId: mine.id });
    if (pending.status !== "pending_approval") throw new Error("expected pending");
    decideApproval("admin1", pending.approvalId, true);
    // Different actor cannot spend someone else's approval.
    expect(runTool(other, "note_delete", { documentId: theirs.id }, pending.approvalId).status).toBe("pending_approval");
    // Same actor, different arguments: not what the human approved.
    expect(runTool(writer, "note_delete", { documentId: another.id }, pending.approvalId).status).toBe("pending_approval");
    expect(store.kbDocuments.has(another.id)).toBe(true);
    // The approved action runs once...
    expect(runTool(writer, "note_delete", { documentId: mine.id }, pending.approvalId).status).toBe("ok");
    // ...and the approval cannot be replayed.
    const again = addDocument("agt1", "Again", "again text here");
    expect(runTool(writer, "note_delete", { documentId: again.id }, pending.approvalId).status).toBe("pending_approval");
    expect(store.approvals.get(pending.approvalId)?.status).toBe("used");
  });
});
