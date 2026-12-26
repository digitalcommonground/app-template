/**
 * Model sources + provider abstraction. Pricing metadata drives the
 * Free-only filter: unknown pricing is hidden under free-only, never
 * assumed free. Keys come from env only (config.ts), server-side only.
 */
import { config } from "./config";
import { HttpError } from "./http";
import { isAbortError, TimeoutError } from "./timeouts";

export type Locality = "local" | "cloud";
export interface ModelInfo {
  id: string; name: string; source: string; locality: Locality;
  /** USD per 1M tokens; null = unknown pricing. */
  pricePerMTokens: number | null;
  tier: "router" | "specialist";
  baseUrl?: string; requiresKey?: keyof typeof config.keys;
  /**
   * Model name the provider expects, when it differs from our catalog
   * id (the catalog id is namespaced by source, e.g. "docker/ai-smollm2",
   * but Docker Model Runner serves that model as "ai/smollm2").
   */
  providerModel?: string;
}
export const isFree = (m: ModelInfo): boolean => m.pricePerMTokens === 0;

export const CATALOG: ModelInfo[] = [
  { id: "mock/echo", name: "Mock (offline demo)", source: "mock", locality: "local", pricePerMTokens: 0, tier: "router" },
  { id: "docker/ai-smollm2", name: "Docker Model Runner (local)", source: "docker-model-runner", locality: "local", pricePerMTokens: 0, tier: "router", baseUrl: config.dockerModelRunnerUrl, providerModel: "ai/smollm2" },
  { id: "local/default", name: "Local OpenAI-compatible (Ollama etc.)", source: "local", locality: "local", pricePerMTokens: 0, tier: "specialist", baseUrl: config.localModelUrl },
  { id: "openrouter/free", name: "OpenRouter free router", source: "openrouter", locality: "cloud", pricePerMTokens: 0, tier: "router", baseUrl: "https://openrouter.ai/api/v1", requiresKey: "openrouter" },
  { id: "openrouter/paid-example", name: "OpenRouter paid example", source: "openrouter", locality: "cloud", pricePerMTokens: 3, tier: "specialist", baseUrl: "https://openrouter.ai/api/v1", requiresKey: "openrouter" },
  { id: "openai/example", name: "OpenAI example", source: "openai", locality: "cloud", pricePerMTokens: 5, tier: "specialist", baseUrl: "https://api.openai.com/v1", requiresKey: "openai" },
  { id: "anthropic/example", name: "Anthropic example", source: "anthropic", locality: "cloud", pricePerMTokens: null, tier: "specialist", requiresKey: "anthropic" },
];

export interface ModelFilter { source?: string; freeOnly?: boolean; localOnly?: boolean; tier?: string }
export function filterModels(models: ModelInfo[], f: ModelFilter = {}): ModelInfo[] {
  return models.filter((m) =>
    (!f.source || m.source === f.source) &&
    (!f.freeOnly || isFree(m)) &&
    (!f.localOnly || m.locality === "local") &&
    (!f.tier || m.tier === f.tier));
}
/** Models usable in this deployment (key present where required). */
export function availableModels(f: ModelFilter = {}): ModelInfo[] {
  const usable = CATALOG.filter((m) => !m.requiresKey || config.keys[m.requiresKey]);
  return filterModels(usable, {
    ...f,
    freeOnly: f.freeOnly ?? config.freeOnly,
    localOnly: f.localOnly ?? config.localOnly,
  });
}
export function globMatch(pattern: string, value: string): boolean {
  const re = new RegExp("^" + pattern.split("*").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*") + "$");
  return re.test(value);
}
/** Server-side policy check on every chat request. */
export function assertModelAllowed(modelId: string, opts: { freeOnly?: boolean } = {}): ModelInfo {
  const model = CATALOG.find((m) => m.id === modelId);
  if (!model) throw new HttpError(400, `Unknown model ${modelId}`, "model_not_allowed");
  if (config.modelAllowlist.length && !config.modelAllowlist.some((p) => globMatch(p, modelId)))
    throw new HttpError(403, "That model is not on this deployment's allowlist", "model_not_allowed");
  if ((opts.freeOnly ?? config.freeOnly) && !isFree(model))
    throw new HttpError(403, "Free-only policy: that model is paid or has unknown pricing", "model_not_allowed");
  if (config.localOnly && model.locality !== "local")
    throw new HttpError(403, "Local-only policy: cloud models are disabled", "model_not_allowed");
  if (model.requiresKey && !config.keys[model.requiresKey])
    throw new HttpError(400, `Source ${model.source} is not configured (missing env key)`, "source_unconfigured");
  return model;
}
/** Transparency badge data rendered with every answer. */
export function modelBadge(m: ModelInfo) {
  return {
    model: m.id, source: m.source, locality: m.locality,
    pricing: m.pricePerMTokens === null ? "unknown" : m.pricePerMTokens === 0 ? "free" : "paid",
    label: `${m.name} · ${m.source} · ${m.locality} · ${m.pricePerMTokens === 0 ? "free" : m.pricePerMTokens === null ? "price unknown" : "paid"}`,
  };
}

export interface ChatMessage { role: "system" | "user" | "assistant"; content: string }
/** Provider abstraction: mock offline; OpenAI-compatible HTTP otherwise. */
export async function complete(
  model: ModelInfo, messages: ChatMessage[],
  timeoutMs: number = config.providerTimeoutMs,
): Promise<string> {
  if (model.source === "mock") {
    const last = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
    const cited = [...messages.map((m) => m.content).join("\n").matchAll(/<retrieved source="([^"]+)"/g)].map((x) => x[1]);
    return `Mock answer to: ${last.slice(0, 200)}${cited.length ? ` Based on retrieved sources ${cited.map((c) => `[${c}]`).join(" ")}.` : ""}`;
  }
  if (!model.baseUrl) throw new HttpError(501, `Provider ${model.source} needs an adapter; see models.ts`, "provider_unimplemented");
  const key = model.requiresKey ? config.keys[model.requiresKey] : undefined;
  try {
    const res = await fetch(`${model.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ model: model.providerModel ?? model.id, messages }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new HttpError(502, `Provider ${model.source} returned ${res.status}`, "provider_error");
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content ?? "";
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (isAbortError(e)) throw new TimeoutError(`Provider ${model.source}`, timeoutMs);
    throw new HttpError(502, `Provider ${model.source} unreachable`, "provider_error");
  }
}
