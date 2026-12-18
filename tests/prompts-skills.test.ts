import { beforeEach, describe, expect, it } from "vitest";
import { createPrompt, deletePrompt, listPrompts, updatePrompt } from "@/lib/server/prompts";
import { composeSystemPrompt, createSkill, deleteSkill, updateSkill } from "@/lib/server/skills";
import { resetStore } from "@/lib/server/store";

beforeEach(() => resetStore());

describe("prompts library", () => {
  it("CRUD with owner isolation; builtins always listed", () => {
    const p = createPrompt("u1", "Mine", "Be terse.");
    expect(listPrompts("u1").some((x) => x.id === p.id)).toBe(true);
    expect(listPrompts("u2").some((x) => x.id === p.id)).toBe(false);
    expect(listPrompts("u2").some((x) => x.id.startsWith("builtin:"))).toBe(true);
    expect(updatePrompt("u1", p.id, { body: "Be kind." }).body).toBe("Be kind.");
    expect(() => updatePrompt("u2", p.id, { body: "x" })).toThrow(/not found/);
    deletePrompt("u1", p.id);
    expect(listPrompts("u1").some((x) => x.id === p.id)).toBe(false);
  });
});
describe("skills", () => {
  it("markdown bundles are versioned; history is append-only", () => {
    const s = createSkill("u1", "Citations", "# Cite every claim");
    const v2 = updateSkill("u1", s.id, "# Cite every claim with [id]");
    expect(v2.version).toBe(2);
    expect(v2.history.map((h) => h.version)).toEqual([1, 2]);
    expect(composeSystemPrompt("Base.", [v2])).toContain("Skill: Citations (v2)");
    expect(() => deleteSkill("u2", s.id)).toThrow(/not found/);
    deleteSkill("u1", s.id);
  });
});
