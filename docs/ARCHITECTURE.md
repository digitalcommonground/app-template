# Architecture

Next.js (App Router) + TypeScript, one deployable. Chosen to match
llm-chat, the sibling app with the most overlapping features (passkeys,
model sources, governance), so patterns and reviewers transfer directly.
FastAPI (passwords) remains right for API-only/vault-style apps; for
web/AI apps with rich client interaction, Next.js keeps UI, API routes,
and MCP in one typed codebase.

```
Browser ──HTTPS──► Next.js app (Vercel)
                     ├─ src/app/            pages + API route handlers (thin)
                     ├─ src/lib/server/     all logic; unit-tested directly
                     │    auth, passkeys, models, governance,
                     │    prompts, skills, kb, tools, mcp, audit, store
                     └─ store seam ──► in-memory (dev/tests) │ Neon Postgres (prod)
Model providers ◄── server-side only; keys from env, never in the browser
Agents ──POST /mcp (scoped token)──► same server logic, agent namespace
```

## Rules of the codebase

- **Route handlers are thin.** They parse input, call `src/lib/server/*`,
  and shape the response. Logic lives in the lib so Vitest can test it
  without HTTP.
- **Server-side enforcement.** Roles, model policy, tool permissions, and
  admin docs are checked on the server for every request. The client
  bundle never contains admin content or provider keys.
- **One store seam.** `store.ts` is the only stateful module. Swap its
  implementation for Postgres without touching callers (see
  `docs/DEPLOY.md`).
- **Governance is a pipeline, not a prompt.** Allowlist → free/local
  policy → rate/cost caps → untrusted-content labelling → provider →
  badge + citations + audit. See `docs/AI_GOVERNANCE.md`.
- **Humans and agents are both users.** Roles: `admin`, `user`, `agent`.
  Agents authenticate with scoped, hashed, expiring, revocable tokens
  over MCP; humans with passkeys/password + session cookie. Agent
  vault namespaces are separate from any human vault.

## Feature map

| Feature | Code | Docs |
| --- | --- | --- |
| Passkeys + password auth, roles | `src/lib/server/auth.ts`, `passkeys.ts` | DEPLOY §3 |
| Admin area + server-only admin docs | `src/app/admin/`, `src/app/api/admin/`, `adminDocs.ts` | SDLC §11 |
| Model sources, free-only, local presets | `src/lib/server/models.ts` | AI_GOVERNANCE |
| System prompts library | `src/lib/server/prompts.ts` | — |
| Skills (versioned markdown bundles) | `src/lib/server/skills.ts` | — |
| Knowledge base (chunk + BM25 + citations) | `src/lib/server/kb.ts` | AI_GOVERNANCE |
| Tools (gating, approval, audit) | `src/lib/server/tools.ts` | AI_GOVERNANCE |
| MCP for agents (expiring tokens) | `src/lib/server/mcp.ts`, `src/app/mcp/` | `docs/MCP.md` |
| Per-agent encrypted vault (share-to-agent) | `src/lib/server/agentVault.ts`, vault tools | CRYPTOGRAPHY §9, MCP §4 |
| Bounded waits (DB/provider timeouts, picker Retry) | `src/lib/server/timeouts.ts`, `/api/models` | AGENTIC-AI §9 |
| Hands-free voice (state machine) | `src/lib/voice.ts`, page voice controls | AGENTIC-AI §8 |
| Process | — | `docs/SDLC.md` |
