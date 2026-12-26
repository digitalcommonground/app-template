# Changelog

## Unreleased

- Review fixes (hardening, no new features):
  - Citation validation now recognises chunk IDs (`doc_x:n`), so
    invented citations in that shape are dropped; retrieved text can
    no longer close its own untrusted label.
  - Tool approvals are bound to the requesting actor and exact
    arguments and are single-use (new approval status `used`).
  - Login runs the same scrypt work for unknown emails; closed
    registration answers 403 before revealing existing emails;
    passkey registration refuses an already-stored credential ID.
  - Malformed JSON bodies, cookies and field types return 400 instead
    of 500; prompt/skill edits cannot blank required fields.
  - MCP notifications get 202 with no body.
  - Docker Model Runner preset sends the provider's model name
    (`ai/smollm2`) via the new optional `providerModel` field.
  - Docs: `SESSION_SECRET` is marked reserved (no code reads it), and
    the incident runbook no longer tells operators to rotate it.

- OpenRouter guardrails standard added to `docs/AI_GOVERNANCE.md`:
  ZDR on, training off, provisional providers off, moderation
  prompt-injection block, sensitive-info block/redact, no budget cap
  by default (explicit cap required when paid models are enabled). Notes that
  guardrails narrow the available model list on purpose and that
  provider fallback must stay inside them. `docs/DEPLOY.md` checklist
  and `AGENTS.md` point at it; doc test pins the standard.

- Scoped-invites pattern documented (`docs/SCOPED-INVITES.md`):
  invite a person to one private page only — single-use high-entropy
  invite stored hashed and shown once, one fixed scope enforced
  server-side on every route (deny-by-default for new routes),
  mandatory expiry, instant revoke of invite and of granted access,
  uniform redemption errors + rate limits, audit without secrets,
  threat model and the isolation tests that prove it. Design only,
  not shipped code; Lessons tabs (For users / For agents), README,
  and AGENTS.md point at it.

- Review mediums fixed: agent identities record their creating admin
  and only that owner/admin may share into the agent vault (100-item
  cap); vault labels are client-encrypted (`labelCiphertext`, never
  plaintext); timeout/rate/cap env config is validated and clamped so
  bad values cannot disable bounds; voice recognition restarts are
  budgeted (5) with exponential backoff and hold-to-talk never
  restarts.

- Lessons sync from llm-chat/passwords work: per-agent encrypted
  vaults with mandatory owner recovery wrap + share-to-agent pattern
  (`agentVault.ts`, `vault_list`/`vault_get`, `POST /api/vault/share`),
  expiring agent tokens (default 90d), MCP operator guide
  (`docs/MCP.md`), hands-free voice pattern (tap loop, hold-to-talk,
  interrupt, wake phrase off by default, hide/30-minute stop;
  `src/lib/voice.ts`), models-hang fix (bounded DB/provider timeouts,
  picker error + Retry), and CI hygiene lessons (deploy workflows
  manual-only; dependency-review unsupported on private repos without
  paid GitHub Advanced Security). Docs + site Lessons tabs updated.

- Lessons + docs for users and agents: `docs/CRYPTOGRAPHY.md`
  (passkey vs master passphrase, zero-knowledge, KDFs, AES-GCM,
  key wrapping, PRF trade-offs, honest implemented/not-implemented
  map), `docs/USER-GUIDE.md` + signed-in `GET /api/docs/user`,
  root `AGENTS.md` operating manual, public agent discovery at
  `GET /llms.txt` and `GET /.well-known/mcp.json` (generated from the
  tool registry, no secrets), and a Lessons tab section on the static
  site (Agentic AI / Cryptography / For users / For agents,
  accessible tabs, no trackers). Admin docs remain admin-only,
  server-enforced, with visibility tests.

- Initial template: Next.js + TypeScript scaffold with passkey/password
  auth and roles, server-enforced admin area, model sources with
  free-only filtering and local presets, prompts library, versioned
  skills, BM25 knowledge base with citations, permission-gated tools,
  authenticated MCP for agents, AI governance constitution, SDLC and
  deploy docs, Vitest suite with coverage thresholds, and CI.
