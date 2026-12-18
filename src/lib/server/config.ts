/** Environment configuration. Server-only; keys never reach the browser. */

/**
 * Parse a numeric env var with validation + clamp: unset, non-numeric,
 * NaN/Infinity, or out-of-range values can never disable a deadline or
 * cap (MODELS_TIMEOUT_MS=abc / -1 / 999999999 must not hang the UI or
 * remove the bound). Falls back, then clamps into [min, max].
 */
export function clampEnvNumber(
  raw: string | undefined, fallback: number, min: number, max: number,
): number {
  const n = raw === undefined || raw.trim() === "" ? NaN : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}
export const config = {
  appName: process.env.APP_NAME ?? "Digital Common Ground App",
  allowSignup: process.env.ALLOW_SIGNUP !== "false",
  webauthnRpId: process.env.WEBAUTHN_RP_ID || undefined,
  webauthnOrigins: (process.env.WEBAUTHN_ORIGINS ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean),
  freeOnly: process.env.AI_FREE_ONLY === "true",
  localOnly: process.env.AI_LOCAL_ONLY === "true",
  modelAllowlist: (process.env.AI_MODEL_ALLOWLIST ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean),
  rateLimitPerMinute: clampEnvNumber(process.env.AI_RATE_LIMIT_PER_MINUTE, 30, 1, 1_000),
  // Bounded waits (docs/AGENTIC-AI.md, models-hang lesson): catalog/DB
  // reads fail fast so the picker can error + offer Retry; provider
  // completions get a longer but still finite deadline.
  modelsTimeoutMs: clampEnvNumber(process.env.MODELS_TIMEOUT_MS, 5_000, 100, 30_000),
  providerTimeoutMs: clampEnvNumber(process.env.PROVIDER_TIMEOUT_MS, 60_000, 1_000, 300_000),
  dailyTokenCap: clampEnvNumber(process.env.AI_DAILY_TOKEN_CAP, 200_000, 1_000, 10_000_000),
  dockerModelRunnerUrl:
    process.env.DOCKER_MODEL_RUNNER_URL ?? "http://localhost:12434/engines/v1",
  localModelUrl: process.env.LOCAL_MODEL_URL ?? "http://localhost:11434/v1",
  keys: {
    openrouter: process.env.OPENROUTER_API_KEY || undefined,
    openai: process.env.OPENAI_API_KEY || undefined,
    anthropic: process.env.ANTHROPIC_API_KEY || undefined,
  },
};
