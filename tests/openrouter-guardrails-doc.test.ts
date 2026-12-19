import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The OpenRouter deployments apply the guardrails standard is provider-side configuration, so
// no runtime code enforces it — this test pins the documented standard
// so it cannot silently drift or be weakened in a docs edit.
const governance = readFileSync("docs/AI_GOVERNANCE.md", "utf8");
const deploy = readFileSync("docs/DEPLOY.md", "utf8");
const agents = readFileSync("AGENTS.md", "utf8");

describe("OpenRouter deployments apply the guardrails standard (docs)", () => {
  it("states every guardrail setting", () => {
    expect(governance).toContain("## OpenRouter deployments apply the guardrails standard");
    expect(governance).toMatch(/Zero Data Retention \(ZDR\) \| \*\*On\*\*/);
    expect(governance).toMatch(/Training \| \*\*Off\*\*/);
    expect(governance).toMatch(/Provisional providers \| \*\*Off\*\*/);
    expect(governance).toMatch(/Moderation: prompt injection \| \*\*Block\*\*/);
    expect(governance).toMatch(/Moderation: sensitive info \| \*\*Block or redact\*\*/);
    expect(governance).toMatch(/Budget cap \| \*\*No default cap\*\*/);
  });

  it("warns that guardrails narrow the model list and bind fallback", () => {
    expect(governance).toContain("The model list narrows");
    expect(governance).toContain("Fallback stays inside the guardrails");
  });

  it("deploy checklist points at the standard", () => {
    expect(deploy).toContain("OpenRouter guardrails");
    for (const item of ["ZDR on", "training off", "provisional providers off", "prompt-injection block", "sensitive-info block/redact", "no budget"])
      expect(deploy).toContain(item);
    expect(deploy).toContain("assigned to the key in use");
  });

  it("agents pointer and honest scope stay", () => {
    expect(agents).toContain("OpenRouter deployments apply the guardrails standard");
    expect(governance).toContain("complement, never replace");
    expect(governance).toContain("never a silent retry");
    expect(governance).toContain("assigned");
  });
});
