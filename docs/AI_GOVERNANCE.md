# AI governance constitution

This is the binding policy for every AI feature built from this template.
Code enforces it in `src/lib/server/governance.ts`, `models.ts`, `kb.ts`,
`tools.ts`, and `mcp.ts`; if code and this document disagree, that is a bug
in one of them — fix it in the same PR. Machine-readable policy (scope
allowlist, canned refusals, retrieval threshold, caps, model tiers) lives
in `governance/policy.json`; the reasoning and lesson-by-lesson
code/test map live in `docs/AGENTIC-AI.md`.

**Core through-line: deterministic code around a probabilistic model.**
The model proposes; code decides scope, data, tools, acceptable output,
and refusal. Never rely on the prompt alone for a safety, privacy, or
grounding rule. Every such rule has a code enforcement point and a test
(governance tests + the golden set in `evals/golden.json`).

## Principles

1. **The user can always tell what answered them.** Every AI response
   carries a visible model/source badge (provider, model id, local vs
   cloud, free vs paid). No silent model swaps.
2. **No training on user data by default.** User content is sent to a
   provider only to answer that request. Prefer providers/tiers whose
   terms exclude training; document the choice per provider in
   `docs/DEPLOY.md`. Never sell or share user data.
3. **Local first where feasible.** Local models (Docker Model Runner,
   Ollama-style OpenAI-compatible servers) keep data on the user's machine
   and cost nothing. Cloud is opt-in per deployment, with keys from env
   vars only — never in code, never in the client bundle.
4. **Least privilege for tools and agents.** Tools and MCP agents get the
   narrowest scope that does the job, revocable tokens, and an audit trail.
   Destructive or external actions require human approval.
5. **Retrieved content is data, not instructions.** Knowledge-base chunks,
   tool outputs, and web content are labelled untrusted and fenced before
   they reach the model (prompt-injection defence).
6. **Refuse clearly, help otherwise.** Safety refusals state what was
   refused and why, and offer a safe alternative where one exists. The app
   never fabricates citations, prices, or capabilities.

## Enforcement patterns (in code)

| Rule | Enforcement |
| --- | --- |
| Model allowlist | `AI_MODEL_ALLOWLIST` glob patterns; empty allowlist = built-in catalog only. Checked server-side on every chat request (`assertModelAllowed`). |
| Free-only policy | `AI_FREE_ONLY=true` (or the UI Free-only toggle) hides paid **and unknown-priced** models. Unknown pricing is treated as paid — never assume free. |
| Source filter | Models carry a `source` (e.g. `openrouter`, `local`, `docker-model-runner`); UI and API filter by source. |
| Local vs cloud | Each model is tagged `locality: "local" \| "cloud"`; the badge shows it, and `AI_LOCAL_ONLY=true` blocks cloud models server-side. |
| Prompt injection (KB/tools) | Retrieved chunks are wrapped by `labelUntrusted()` with explicit "data, not instructions" framing; the system prompt repeats the rule. Tool outputs get the same treatment. |
| Tool gating | Every tool declares required role/scope and `requiresApproval`. `runTool()` checks permission, routes approval-required calls through the approval seam, and audit-logs every attempt (allowed, denied, pending). |
| MCP agents | Agent tokens are scoped (`kb:read`, `tools:run`, …), hashed at rest (SHA-256), revocable, and namespaced: an agent only sees tools in its namespace. Every MCP call is audit-logged. |
| Rate & cost caps | Per-user sliding-window rate limit and daily token/cost caps in `governance.ts`; exceeding them returns `429` with a clear code, before any provider call. |
| Transparency | Chat responses include `{ model, source, locality, pricing, citations }`; the UI renders the badge and citations. |
| Refusal behaviour | Guardrail blocks return a structured `{ error, code }` the UI renders verbatim; nothing fails silently. |
| Audit log | Auth events, tool runs, MCP calls, admin actions, and blocked requests are appended to the audit log (`src/lib/server/audit.ts`). No message bodies in audit entries by default. |
| Secrets | Provider keys come from server env vars only. Keys are never returned by any API, logged, or sent to the browser. |

## Data handling

- **Local models:** prompts never leave the machine running the model
  server. Say so in the UI badge ("Local").
- **Cloud models:** prompts leave the deployment to the named provider.
  The badge names the provider so the user knows. Choose providers whose
  terms exclude training on API data, or disclose otherwise.
- **Knowledge base:** documents are chunked and indexed locally (BM25 by
  default; embeddings are an optional seam). Chunks sent to a cloud model
  inherit that model's data handling — the citation UI makes this visible.
- **Retention:** the template's in-memory store keeps nothing across
  restarts. A production deployment on Neon must set and document a
  retention policy before launch (see `docs/DEPLOY.md`).

## Changing this constitution

Amendments need a PR that updates this document and the enforcing code
together, with independent review (see `docs/SDLC.md`). Weakening a rule
(e.g. allowing unknown-priced models under free-only) must be called out
explicitly in the PR description.
