# Deploying: Vercel + Neon

The template runs anywhere Node 22+ runs. The supported production path is
Vercel (app) + Neon (Postgres), matching the sibling Digital Common Ground
apps.

## Two deploy modes — read this first

This repo carries a `vercel.json` that deploys **`site/` as a static
docs/landing page** (framework: Other/static, output directory `site`,
no build command, no env vars). That is how the template's own public
page is hosted: import the repo into Vercel as project `app-template`
under the Digital Common Ground team and it just works.

When you build a real app from the template, you deploy the **Next.js
app** instead: delete `vercel.json` (and `site/` if you don't want the
landing page) in your copy, then import with the Next.js framework
preset and follow the rest of this document. Do not ship the static
`vercel.json` with an app deployment — it would serve the landing page
instead of your app.

## 1. Database (Neon)

1. Create a Neon project (or add Neon from the Vercel Marketplace, which
   wires `DATABASE_URL` for you). Pick a region near your users.
2. Copy the pooled connection string into `DATABASE_URL`.

The template ships with an **in-memory store** (`src/lib/server/store.ts`)
so it runs and tests with zero setup. That store loses data on restart and
does not work across serverless instances — before real users, replace it
with Postgres behind the same interface:

- Tables needed: `users`, `sessions`, `passkeys`, `auth_challenges`,
  `prompts`, `skills`, `kb_documents`, `kb_chunks`, `agent_tokens`,
  `audit_log`, `tool_approvals`.
- Migrations: add a `migrations/` folder with numbered SQL files and run
  them in the deploy step (or on cold start, guarded by an advisory lock).
  Review migrations like code; never edit a shipped migration.
- Keep token/session storage hashed-at-rest exactly as the in-memory store
  does — the schema stores hashes, never raw tokens.
- Tables also include `agent_vault_items` (ciphertext + nonce + agent
  wrap + owner-recovery wrap; see `docs/CRYPTOGRAPHY.md` §9) and
  `agent_tokens.expires_at` — expiry is mandatory, not optional.
- **Bound every DB wait** (models-hang lesson): set connection,
  statement, and query timeouts in the driver/pool, and keep
  `MODELS_TIMEOUT_MS` finite. A cold-start query with no deadline
  hangs the model picker; the picker must error + offer Retry.

## 2. Vercel project

1. Import the GitHub repo into the Digital Common Ground Vercel team.
   Framework preset: Next.js. Root directory: repo root.
2. Set environment variables (Production, and Preview if wanted) — see
   `.env.example` for the full list. At minimum:
   - `DATABASE_URL` (once on Postgres)
   - `SESSION_SECRET` — long random string (reserved: the template's
     sessions are random tokens stored as hashes and do not read it yet)
   - `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGINS` — see passkeys below
   - Provider keys you actually use (`OPENROUTER_API_KEY`, …). Unset keys
     simply disable that source; the app still runs.
   - Governance switches (`AI_FREE_ONLY`, `AI_LOCAL_ONLY`,
     `AI_MODEL_ALLOWLIST`) per `docs/AI_GOVERNANCE.md`.
   - If `OPENROUTER_API_KEY` is set: apply the OpenRouter guardrails
     standard (`docs/AI_GOVERNANCE.md`) on the account/key — ZDR on,
     training off, provisional providers off, moderation
     prompt-injection block, sensitive-info block/redact, no budget
     cap unless deliberately set. Expect a narrower model list.
     Verify the policy is assigned to the key in use and ZDR covers every model group; record the date verified in the deployment notes.
3. Deploy. Then run the production smoke test from `docs/SDLC.md` §7.

### Vercel Hobby author rule

On Hobby with a private repo, production deployments are **blocked** if the
commit author is not the Vercel account owner. Author deployable commits
as the team owner account, or add an owner-authored commit on top. Always
confirm the deployment shows Ready — blocked deployments do not error
loudly for the pusher.

## 3. Custom domain + passkey RP notes

Passkeys are bound to one registrable domain (the RP ID). A passkey created
on `your-app.vercel.app` will not work on `app.example.org`, and vice
versa — they cannot share an RP ID.

This template derives the RP ID per request host (the pattern from
llm-chat PR #12): if `WEBAUTHN_RP_ID` covers the request host it is used,
otherwise the host itself becomes the RP ID, provided the origin is in
`WEBAUTHN_ORIGINS`. Practical consequences:

- Add **every** origin users will sign in from to `WEBAUTHN_ORIGINS`
  (comma-separated, exact `https://host`).
- Pick one canonical domain before inviting users; passkeys registered on
  a preview/vercel.app domain stay on that domain.
- Subdomains of one registrable domain can share an RP ID
  (`WEBAUTHN_RP_ID=example.org` covers `app.example.org`).
- After adding a domain in Vercel, add its DNS records (CNAME/TXT as
  Vercel instructs; DNS-only, not proxied, for verification), wait for
  Valid Configuration + certificate, then update `WEBAUTHN_ORIGINS` and
  redeploy before testing passkeys there.

## 4. Local models in production

`DOCKER_MODEL_RUNNER_URL` / `LOCAL_MODEL_URL` point at a model server the
**server** can reach. On Vercel that is not your laptop — local presets are
for local/self-hosted runs. In production they will simply report
unavailable unless you host a reachable model server; the UI badge keeps
local vs cloud honest either way.

## 5. CI / deploy workflow triggers

Deploy workflows start **manual-only** (`workflow_dispatch`): a
push-triggered deploy that lacks secrets/permissions fails every PR
and teaches people to ignore red CI (see `docs/SDLC.md` §10). The
same section covers dependency review: unsupported on private repos
without paid GitHub Advanced Security — skip it there, keep secret
scanning and the test gate, and comment why.

## 6. Before real users — checklist

- [ ] Postgres store + migrations replace the in-memory store
- [ ] Retention policy set and documented; audit-log retention ≥ 30 days
- [ ] Provider keys scoped; spend cap set if paid models are enabled (no default cap — see OpenRouter guardrails standard)
- [ ] Governance switches reviewed (`docs/AI_GOVERNANCE.md`)
- [ ] Canonical domain chosen; passkeys tested there end to end
- [ ] First admin created, registration policy decided (`ALLOW_SIGNUP`)
- [ ] Production smoke test passed (SDLC §7)
