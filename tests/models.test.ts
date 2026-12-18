import { describe, expect, it } from "vitest";
import { assertModelAllowed, CATALOG, filterModels, globMatch, isFree, modelBadge } from "@/lib/server/models";

describe("model filtering", () => {
  it("free-only hides paid AND unknown-priced models", () => {
    const free = filterModels(CATALOG, { freeOnly: true });
    expect(free.every(isFree)).toBe(true);
    expect(free.map((m) => m.id)).not.toContain("anthropic/example"); // unknown price
    expect(free.map((m) => m.id)).not.toContain("openrouter/paid-example");
  });
  it("filters by source and locality; local presets present", () => {
    expect(filterModels(CATALOG, { source: "docker-model-runner" })[0]?.baseUrl).toContain("12434");
    expect(filterModels(CATALOG, { source: "local" })[0]?.baseUrl).toContain("11434");
    expect(filterModels(CATALOG, { localOnly: true }).every((m) => m.locality === "local")).toBe(true);
  });
  it("assertModelAllowed enforces free-only and unknown models", () => {
    expect(assertModelAllowed("mock/echo", { freeOnly: true }).id).toBe("mock/echo");
    expect(() => assertModelAllowed("anthropic/example", { freeOnly: true })).toThrow(/Free-only/);
    expect(() => assertModelAllowed("nope/nope")).toThrow(/Unknown model/);
  });
  it("badge shows model, source, locality, pricing", () => {
    const badge = modelBadge(CATALOG.find((m) => m.id === "mock/echo")!);
    expect(badge.label).toContain("local");
    expect(badge.pricing).toBe("free");
  });
  it("glob allowlist patterns", () => {
    expect(globMatch("openrouter/*:free", "openrouter/x:free")).toBe(true);
    expect(globMatch("claude-*", "gpt-1")).toBe(false);
  });
});
