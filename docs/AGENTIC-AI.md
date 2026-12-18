# Agentic AI lessons (how this template builds AI features)

Adapted from the Digital Common Ground agentic-AI lessons shared across
the sibling apps (AskCradle, ELI5 Park, Stepwise, Jobwise, llm-chat).
Every rule below names its code enforcement point and its test — a rule
without both is a wish, not a control.

## Core through-line

**Deterministic code around a probabilistic model.** The model proposes;
code decides what is in scope, what data it may see, what tools it may
call, what output is acceptable, and when to refuse. Never rely on the
prompt alone for a safety, privacy, or grounding rule — enforce it in
code, by construction where possible, and prove it with tests.
Enforcement: the hand-rolled pipeline in `src/lib/server/chat.ts`
(caps → injection → scope → redact → retrieve → compose → model →
validate → badge/audit). Tests: `tests/governance.test.ts`,
`tests/evals.test.ts`.

## 1. Retrieval grounding

- BM25 (keyword ranking — not an LLM) when exact terminology matters, the
  corpus is small/medium, or you want dependency-free, inspectable
  retrieval. Code: `src/lib/server/kb.ts` (`searchKb`).
- Small top-k (policy: top-5) of **labeled** retrieved blocks only
  (`labelUntrusted` in `governance.ts`): untrusted data, not instructions.
- Citations restricted to retrieved source IDs; code validates every
  citation against that allowlist and drops invented ones
  (`validateCitations`/`sanitizeOutput`). Tests prove invented citations
  never reach the user.
- Filter before ranking/generation (owner, tags — the age-fit-filter
  pattern). Code: `searchKb` filters the pool before scoring.
- If retrieval alone answers well, don't add a model (client-side BM25
  with no LLM/server is a valid, cheaper design).
- Anti-RAG option: for a tiny corpus, full-context prompt-cached stuffing
  can beat RAG (retrieval adds recall risk). Choose by corpus size and
  recall cost; document why in the app README. This template defaults to
  retrieval because its KB is user-grown and unbounded.
- Guard the failure mode: hallucinated facts/citations, drift from
  sources, answering from model memory when sources are silent →
  threshold refusal (§2) + citation validation.

## 2. Scope boundaries / allowlist

- In-scope topics are an **allowlist** in `governance/policy.json`
  (machine-readable) under the constitution in `docs/AI_GOVERNANCE.md` —
  not just a denylist.
- Out-of-scope = deterministic canned refusal **before any model spend**
  (`inScope` + `cannedRefusal` in `governance.ts`, checked in `chat.ts`).
  Sensitive domains redirect to a professional instead of answering
  (see `refusals` in policy.json).
- Threshold refusals: below the BM25 relevance cutoff, canned refusal —
  low retrieval confidence means refuse/redirect, never improvise
  (`retrieveOrRefuse` in `kb.ts`). Misses are logged
  (`store.thresholdMisses` + audit) for eval review.
- Tune safety-first: refusing too much beats answering unsafely.

## 3. Guardrails and PII redaction (pre-model)

Layered gates, pre-model-spend where possible: length caps, rate/cost
caps, injection blocks, scope check, PII scrub (`governance.ts`).
Output gates validate schema/citations/scope/policy before returning;
on failure, drop/refuse rather than ship unchecked model text.

- Redact PII in code before the model call: regex for email, phone, SSN,
  card, and common secret formats (`redactPii`).
- **Honest limits: regex redaction is not NER.** Free-text names typed
  into a question may not be scrubbed. Do not overclaim this in user
  copy.
- Stronger pattern — **allowlist-by-construction**: never interpolate
  personal fields (name, email, profile) into prompts at all; send only
  generic context ("the child is 2 years old", not who they are).
  `chat.ts` follows this; a test asserts profile fields never appear in
  the composed prompt.
- Prefer browser-only computation for sensitive inputs (calculators that
  never send financial data to a server) over redacting later.

## 4. Evals and governance tests

- Golden set in `evals/golden.json`: in-scope, out-of-scope, edge, and
  adversarial cases, run by `tests/evals.test.ts` against the real
  pipeline (mock model, so it is deterministic and free).
- Governance unit tests assert the deterministic layer, not model
  quality: redactions happen, injection is refused pre-model-call,
  out-of-scope is refused, citations ⊆ retrieved IDs, below-threshold
  retrieval refuses (`tests/governance.test.ts`).
- No LLM in a feature? Say plainly there are no model evals; test
  retrieval/refusal thresholds instead.
- Every real failure becomes a golden-set case **before** it is fixed.

## 5. Context engineering

- Minimal context: only what the task needs — limited history, fewer
  tools, labeled retrieved blocks (`src/lib/server/memory.ts` caps each
  slice). Stable prefix (system prompt + skills) first for prompt
  caching; variable user/retrieved content after it.
- Design for the smallest context you may run on (local models); degrade
  gracefully.
- Memory types, kept distinct — canonical example, ordering groceries:
  episodic = ordered gummies last Tuesday; semantic = likes lime;
  procedural = the ordering steps; short-term = the current cart
  conversation. Retrieve the relevant slice; never dump all memory in.

## 6. MCP and hand-rolled tools

- Few, well-scoped MCP tools with clear schemas and least privilege
  (`src/lib/server/mcp.ts`, `tools.ts`): scoped, hashed, **expiring**,
  revocable agent tokens; per-agent namespace (incl. the encrypted
  per-agent vault, `agentVault.ts`); audit on every call. Operator
  guide: `docs/MCP.md`.
- Hand-rolled is fine and often preferable: plain JSON-RPC, plain-code
  orchestration stages, schema validation in code.
- Run code / call the tool, don't guess: deterministic tools for
  computation and lookup; the model only for language/judgment.
- **No framework claims:** this template uses no LangChain/LangGraph/
  AutoGen/CrewAI/LlamaIndex-style framework. Describe it accurately:
  hand-rolled orchestration, BM25 RAG, schema validation.
- Roadmap: A2A agent cards (discovery: capabilities, how to use each
  other, authentication) can sit in front of MCP — e.g. one company's
  shopping agent getting help from another's logistics agent.

## 7. Multi-agent: lean specialists, tiering, coordination cost

- Start with one main agent. Add specialists only when a distinct
  role/tool/context boundary pays for itself — coordination cost is real
  and token cost balloons with agent count. Template default: lean.
- Model tiering (`tierFor` in `governance.ts`, tiers in policy.json):
  weaker/cheaper/free/local model for routing/coordination, stronger
  model only for hard reasoning/generation.
- Cap steps and tokens in code (`StepBudget`, daily token cap, rate
  limit); structured handoffs; deterministic stop conditions. Watch for
  hallucination, endless loops, tool misuse, grounding loss, drift.

## 8. Hands-free voice: a state machine, not a pile of callbacks

Tap-to-talk loop (listen → submit → speak → listen), hold-to-talk
one-shot, interrupt/barge-in, and an optional wake phrase **off by
default** — implemented as a pure, unit-tested state machine
(`src/lib/voice.ts`); the UI only runs its effects (recognition,
speech synthesis, submit) and feature-detects the Web Speech APIs so
unsupported browsers keep the text path. Hard stops: page hide and a
30-minute cap, so a forgotten session never keeps the mic open.
Restart recognition only after speech finishes — tight auto-restart
loops chime on some Android browsers. Voice transcripts go through
the same governance pipeline as typed text; voice is an input
modality, not a bypass. Real-device mic testing is a per-app manual
step. Tests: `tests/voice.test.ts`.

## 9. Bounded waits: no unbounded await in a request path

The models-hang lesson: a model picker hung forever on cold start
because catalog/DB/provider reads had no deadline. Rule: **every**
DB and provider call in a request path is bounded, and the UI
surfaces failure as an error with **Retry**, never an endless
spinner. Here: `withTimeout` + typed 504s (`src/lib/server/timeouts.ts`),
`MODELS_TIMEOUT_MS` bounds `/api/models`, `PROVIDER_TIMEOUT_MS` bounds
provider completions, and the picker bounds its own fetch (8s) and
shows loading → error + Retry. When swapping in Postgres, set
connection/statement/query timeouts in the driver too — an app-level
race does not cancel a stuck query server-side. Tests:
`tests/timeouts.test.ts`.

## Lesson → code → test map

| Lesson | Code | Test |
| --- | --- | --- |
| Deterministic pipeline | `chat.ts` stage order | `tests/evals.test.ts` |
| BM25 top-k, filter-before-rank | `kb.ts searchKb` | `tests/kb.test.ts` |
| Citation allowlist | `governance.ts validateCitations/sanitizeOutput` | `tests/governance.test.ts` |
| Threshold refusal + miss log | `kb.ts retrieveOrRefuse` | `tests/kb.test.ts` |
| Scope allowlist, canned refusal pre-spend | `policy.json`, `governance.ts inScope` | `tests/governance.test.ts`, golden set |
| Injection block, caps | `governance.ts` | `tests/governance.test.ts` |
| PII redaction + honest limits | `governance.ts redactPii` | `tests/governance.test.ts` |
| Allowlist-by-construction context | `chat.ts` compose stage | `tests/governance.test.ts` |
| Output validation | `chat.ts` validate stage | `tests/evals.test.ts` |
| Golden-set evals | `evals/golden.json` | `tests/evals.test.ts` |
| Memory types / minimal context | `memory.ts buildContext` | `tests/memory.test.ts` |
| Small scoped MCP tools | `mcp.ts`, `tools.ts` | `tests/mcp.test.ts`, `tests/tools.test.ts` |
| Tiering + step/token caps | `governance.ts tierFor/StepBudget` | `tests/governance.test.ts` |
| Hand-rolled, no framework | whole `src/lib/server/` | dependency list in `package.json` |
| Hands-free voice loop, wake phrase off, hide/timeout stop | `src/lib/voice.ts`, page voice controls | `tests/voice.test.ts` |
| Bounded DB/provider waits, picker error + Retry | `timeouts.ts`, `/api/models`, picker UI | `tests/timeouts.test.ts` |
| Per-agent vault, owner recovery wrap, expiring tokens | `agentVault.ts`, `mcp.ts`, `docs/MCP.md` | `tests/agent-vault.test.ts` |
