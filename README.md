# Digital Common Ground — app template

A runnable starting point for new Digital Common Ground web/AI apps:
passkey + password auth with roles, a server-enforced admin area, model
sources with free-only filtering and local presets, a system-prompts
library, versioned skills, a citable knowledge base, permission-gated
tools, and an authenticated MCP endpoint for agents — all under a written
AI governance constitution, with heavy unit tests and CI.

**Stack: Next.js + TypeScript.** Most Digital Common Ground features are
web/AI, and this matches llm-chat (the sibling with passkeys, model
sources, and governance), so patterns, reviewers, and fixes transfer
directly. One deployable holds UI, API routes, and MCP; the data layer is
a single seam (`src/lib/server/store.ts`) that starts in-memory for
dev/tests and swaps to Neon Postgres for production.

## Quick start

```bash
git clone git@github.com:digitalcommonground/app-template.git my-app
cd my-app
cp .env.example .env.local   # placeholders only; fill in what you use
npm install
npm run dev                  # http://localhost:3000
```

First account created becomes `admin`; later sign-ups are `user`
(`ALLOW_SIGNUP=false` closes registration after the first account).
Add a passkey from the home page after signing in; email/password always
works as fallback.

## Verify (the full gate — see docs/SDLC.md)

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run build
```

## What's inside

| Area | Where |
| --- | --- |
| Process: design notes, rebase flow, review, smoke tests | `docs/SDLC.md` |
| Agent operating manual (never-do list, stop conditions, handoff) | `AGENTS.md` |
| Lessons: agentic AI, mapped to code + tests | `docs/AGENTIC-AI.md` |
| Lessons: cryptography for novices (passkey vs passphrase, zero-knowledge, wrapping) | `docs/CRYPTOGRAPHY.md` |
| User guide (scope/refusals, privacy, models, approvals) | `docs/USER-GUIDE.md`, `GET /api/docs/user` (signed-in) |
| MCP operator guide (identities, scopes, expiry/rotation, approvals, agent vault) | `docs/MCP.md` |
| Scoped invites pattern (share one page, not the account; design, not yet shipped) | `docs/SCOPED-INVITES.md` |
| Agent discovery (no secrets; tools still need a scoped token) | `GET /llms.txt`, `GET /.well-known/mcp.json` |
| AI governance constitution + enforcement map | `docs/AI_GOVERNANCE.md` |
| Vercel + Neon deploy, domains, passkey RP notes | `docs/DEPLOY.md` |
| Architecture + feature map | `docs/ARCHITECTURE.md` |
| Auth (passkeys, password, sessions, roles) | `src/lib/server/auth.ts`, `passkeys.ts` |
| Admin area (server-enforced, docs never in client bundle) | `src/app/admin/`, `src/lib/server/adminDocs.ts` |
| Model sources / free-only / local presets | `src/lib/server/models.ts` |
| Prompts library, skills | `src/lib/server/prompts.ts`, `skills.ts` |
| Knowledge base (BM25, citations, injection labelling) | `src/lib/server/kb.ts` |
| Tools (gating, approval seam, audit) | `src/lib/server/tools.ts` |
| MCP for agents (scoped, expiring, hashed tokens) | `src/lib/server/mcp.ts`, `POST /mcp` |
| Per-agent encrypted vault (share-to-agent, owner recovery wrap) | `src/lib/server/agentVault.ts`, `POST /api/vault/share` |
| Bounded waits (timeouts, picker error + Retry) | `src/lib/server/timeouts.ts` |
| Hands-free voice (tap/hold/interrupt, wake phrase off) | `src/lib/voice.ts` |
| Tests (Vitest + coverage thresholds) | `tests/`, `vitest.config.ts` |
| CI | `.github/workflows/ci.yml` |

Local model presets work out of the box if you run them:
Docker Model Runner (`http://localhost:12434/engines/v1`) and any
OpenAI-compatible local server such as Ollama
(`http://localhost:11434/v1`). Cloud sources activate when their env key
is set; with no keys at all, a built-in mock model keeps the whole app —
chat, KB citations, tools, MCP — runnable and testable offline.

## AI behaviour checklist (per docs/AGENTIC-AI.md)

- **Scope allowlist:** `governance/policy.json` (`allowedTopics` /
  `allowedKeywords`) under the constitution in `docs/AI_GOVERNANCE.md`.
  Tighten it per app — the template defaults are deliberately broad.
- **Refusal behaviour:** out-of-scope and below-relevance-threshold
  questions get deterministic canned refusals before any model spend;
  threshold misses are logged for eval review.
- **Retrieval choice and why:** BM25 keyword ranking (exact terminology,
  dependency-free, inspectable), top-5 labeled blocks, filter-before-rank.
  For a tiny corpus, full-context stuffing may beat RAG — document the
  choice if you switch. If retrieval alone answers, skip the model.
- **Citation validation:** the model may cite only source IDs retrieval
  returned; code drops invented citations before the answer is shown.
- **PII handling and honest limits:** regex redaction (email/phone/SSN/
  card/secrets) before the model call, plus allowlist-by-construction
  context (profile fields are never interpolated). **Regex is not NER** —
  free-text names in a question may not be scrubbed; don't overclaim.
- **Evals:** golden set at `evals/golden.json`, run by
  `tests/evals.test.ts`; governance tests in `tests/governance.test.ts`.
  Add a failing golden case for every real failure before fixing it.
- **MCP tools and schemas:** few, well-scoped tools in
  `src/lib/server/tools.ts`, exposed via `POST /mcp` to scoped, hashed,
  expiring, revocable agent tokens (`src/lib/server/mcp.ts`).
  Operators: `docs/MCP.md`. Secrets reach agents only via the
  per-agent encrypted vault (share-to-agent + owner recovery wrap),
  never via human credentials.
- **Model tiering:** cheap/free/local router tier for routing/retrieval,
  stronger specialist tier only for hard generation (`policy.json` tiers).
- **Step/token caps:** `StepBudget`, rate limit, and daily token cap
  enforced in code (`src/lib/server/governance.ts`).
- **Deliberately NOT used:** no LangChain/LangGraph/AutoGen/CrewAI/
  LlamaIndex-style framework — hand-rolled orchestration, BM25 RAG, and
  schema validation in plain code. No analytics, trackers, or ads.

## Making it yours

1. Rename the app (`package.json`, `APP_NAME`), set env vars.
2. Replace the in-memory store with Neon Postgres (docs/DEPLOY.md §1).
3. Trim features you don't need; keep the governance pipeline.
4. Follow `docs/SDLC.md` from the first PR.

The static page in `site/` carries a Lessons section (Agentic AI /
Cryptography / For users / For agents tabs) summarising the docs
above. Admin documentation stays admin-only and server-enforced
(`GET /api/admin/docs`); user docs are for signed-in users; agent docs
are readable via the repo and discovery endpoints.

No secrets or personal data belong in this repo — placeholders in
`.env.example` only.
