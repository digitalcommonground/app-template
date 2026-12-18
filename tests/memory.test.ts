import { describe, expect, it } from "vitest";
import { buildContext } from "@/lib/server/memory";

describe("context engineering / memory types", () => {
  it("keeps memory types distinct, caps slices, stable prefix first", () => {
    const { system, user } = buildContext("STABLE PREFIX", {
      episodic: ["ordered gummies last Tuesday"],
      semantic: ["likes lime"],
      procedural: ["open store", "add to cart", "check out"],
      shortTerm: Array.from({ length: 20 }, (_, i) => `turn ${i}`),
    }, "order more gummies");
    expect(system).toBe("STABLE PREFIX");
    expect(user).toContain("ordered gummies last Tuesday");
    expect(user).toContain("likes lime");
    expect(user).not.toContain("turn 0"); // history trimmed to cap
    expect(user).toContain("turn 19");
    expect(user.indexOf("Request")).toBeGreaterThan(user.indexOf("Known preferences"));
  });
});
