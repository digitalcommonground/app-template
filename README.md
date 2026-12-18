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
| AI governance constitution + enforcement map | `docs/AI_GOVERNANCE.md` |
| Vercel + Neon deploy, domains, passkey RP notes | `docs/DEPLOY.md` |
| Architecture + feature map | `docs/ARCHITECTURE.md` |
| Auth (passkeys, password, sessions, roles) | `src/lib/server/auth.ts`, `passkeys.ts` |
| Admin area (server-enforced, docs never in client bundle) | `src/app/admin/`, `src/lib/server/adminDocs.ts` |
| Model sources / free-only / local presets | `src/lib/server/models.ts` |
| Prompts library, skills | `src/lib/server/prompts.ts`, `skills.ts` |
| Knowledge base (BM25, citations, injection labelling) | `src/lib/server/kb.ts` |
| Tools (gating, approval seam, audit) | `src/lib/server/tools.ts` |
| MCP for agents (scoped hashed tokens) | `src/lib/server/mcp.ts`, `POST /mcp` |
| Tests (Vitest + coverage thresholds) | `tests/`, `vitest.config.ts` |
| CI | `.github/workflows/ci.yml` |

Local model presets work out of the box if you run them:
Docker Model Runner (`http://localhost:12434/engines/v1`) and any
OpenAI-compatible local server such as Ollama
(`http://localhost:11434/v1`). Cloud sources activate when their env key
is set; with no keys at all, a built-in mock model keeps the whole app —
chat, KB citations, tools, MCP — runnable and testable offline.

## Making it yours

1. Rename the app (`package.json`, `APP_NAME`), set env vars.
2. Replace the in-memory store with Neon Postgres (docs/DEPLOY.md §1).
3. Trim features you don't need; keep the governance pipeline.
4. Follow `docs/SDLC.md` from the first PR.

No secrets or personal data belong in this repo — placeholders in
`.env.example` only.
