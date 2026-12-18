/** Environment configuration. Server-only; keys never reach the browser. */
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
  rateLimitPerMinute: Number(process.env.AI_RATE_LIMIT_PER_MINUTE ?? 30),
  // Bounded waits (docs/AGENTIC-AI.md, models-hang lesson): catalog/DB
  // reads fail fast so the picker can error + offer Retry; provider
  // completions get a longer but still finite deadline.
  modelsTimeoutMs: Number(process.env.MODELS_TIMEOUT_MS ?? 5_000),
  providerTimeoutMs: Number(process.env.PROVIDER_TIMEOUT_MS ?? 60_000),
  dailyTokenCap: Number(process.env.AI_DAILY_TOKEN_CAP ?? 200_000),
  dockerModelRunnerUrl:
    process.env.DOCKER_MODEL_RUNNER_URL ?? "http://localhost:12434/engines/v1",
  localModelUrl: process.env.LOCAL_MODEL_URL ?? "http://localhost:11434/v1",
  keys: {
    openrouter: process.env.OPENROUTER_API_KEY || undefined,
    openai: process.env.OPENAI_API_KEY || undefined,
    anthropic: process.env.ANTHROPIC_API_KEY || undefined,
  },
};
