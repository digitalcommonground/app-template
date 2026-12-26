import { afterEach, describe, expect, it, vi } from "vitest";
import { CATALOG, complete, type ModelInfo } from "@/lib/server/models";
import { clampEnvNumber } from "@/lib/server/config";
import { isAbortError, TimeoutError, withTimeout } from "@/lib/server/timeouts";

afterEach(() => vi.unstubAllGlobals());

describe("bounded waits (models-hang lesson)", () => {
  it("withTimeout resolves fast work and rejects slow work with 504", async () => {
    await expect(withTimeout("Catalog", 1_000, async () => 42)).resolves.toBe(42);
    const slow = withTimeout("Catalog", 10, () => new Promise((r) => setTimeout(r, 200)));
    await expect(slow).rejects.toBeInstanceOf(TimeoutError);
    await expect(withTimeout("Catalog", 10, () => new Promise((r) => setTimeout(r, 200))))
      .rejects.toMatchObject({ status: 504, code: "timeout" });
  });

  it("provider completion times out as a typed 504, not a hang", async () => {
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () =>
          reject(Object.assign(new Error("aborted"), { name: "TimeoutError" })));
      }));
    const model: ModelInfo = {
      id: "local/default", name: "Local", source: "local", locality: "local",
      pricePerMTokens: 0, tier: "specialist", baseUrl: "http://localhost:11434/v1",
    };
    await expect(complete(model, [{ role: "user", content: "hi" }], 10))
      .rejects.toMatchObject({ status: 504, code: "timeout" });
  });

  it("provider HTTP failure stays a 502 provider_error", async () => {
    vi.stubGlobal("fetch", async () => new Response("nope", { status: 503 }));
    const model: ModelInfo = {
      id: "local/default", name: "Local", source: "local", locality: "local",
      pricePerMTokens: 0, tier: "specialist", baseUrl: "http://localhost:11434/v1",
    };
    await expect(complete(model, [{ role: "user", content: "hi" }], 1_000))
      .rejects.toMatchObject({ status: 502, code: "provider_error" });
  });

  it("sends the provider's own model name when the catalog id differs", async () => {
    let sent: { model?: string } = {};
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return Response.json({ choices: [{ message: { content: "ok" } }] });
    });
    const docker = CATALOG.find((m) => m.id === "docker/ai-smollm2")!;
    await expect(complete(docker, [{ role: "user", content: "hi" }], 1_000)).resolves.toBe("ok");
    expect(sent.model).toBe("ai/smollm2");
  });

  it("timeout config is validated and clamped (bad env cannot disable bounds)", () => {
    expect(clampEnvNumber(undefined, 5_000, 100, 30_000)).toBe(5_000);
    expect(clampEnvNumber("", 5_000, 100, 30_000)).toBe(5_000);
    expect(clampEnvNumber("abc", 5_000, 100, 30_000)).toBe(5_000);
    expect(clampEnvNumber("NaN", 5_000, 100, 30_000)).toBe(5_000);
    expect(clampEnvNumber("Infinity", 5_000, 100, 30_000)).toBe(5_000);
    expect(clampEnvNumber("-1", 5_000, 100, 30_000)).toBe(100);
    expect(clampEnvNumber("0", 5_000, 100, 30_000)).toBe(100);
    expect(clampEnvNumber("999999999", 5_000, 100, 30_000)).toBe(30_000);
    expect(clampEnvNumber("2500", 5_000, 100, 30_000)).toBe(2_500);
  });

  it("isAbortError recognises abort/timeout rejections only", () => {
    expect(isAbortError(Object.assign(new Error("x"), { name: "AbortError" }))).toBe(true);
    expect(isAbortError(new Error("x"))).toBe(false);
    expect(isAbortError("x")).toBe(false);
  });
});
