# Software development lifecycle

Digital Common Ground apps are small, public-good, and maintained by a mix of
humans and AI agents. This process keeps that safe and reviewable.

## 1. Design note first

Before code, write a short design note (in the PR description or `docs/`):
problem, users, scope and non-goals, data touched, security/privacy impact,
alternatives considered, and how it will be verified. Security-sensitive work
(auth, tokens, tools, uploads, model providers) also needs a threat model:
assets, trust boundaries, likely attackers, abuse cases, and mitigations.
No design note, no implementation — except for trivial fixes, which still
state the problem and fix in the commit body.

## 2. Branch from latest main, rebase — never merge main in

```bash
git fetch origin
git switch -c feat/short-name origin/main
# ... work ...
git fetch origin && git rebase origin/main
```

Always fetch latest `main` first and rebase the branch onto it. Never merge
`main` into a feature branch. If `main` moves while a PR is open, fetch and
rebase again. Do not force-push over a branch someone else (human or agent)
is actively updating; coordinate first.

## 3. Small, logical, conventional commits

- One logical change per commit; a reviewer should be able to accept or
  revert it alone.
- Format: `type(scope): summary` then a body explaining **why**, not just
  what. Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`, `ci`.
- Tests ship in the same commit (or an immediately adjacent one) as the code
  they cover. A behaviour change without a test is unfinished.
- No secrets, keys, personal data, or real user content in commits — ever.
  Placeholder values only in `.env.example`.

## 4. Verify before asking for review

Run the full local gate; all of it must pass:

```bash
npm run lint
npm run typecheck
npm run test:coverage   # full suite + coverage thresholds
npm run build           # production build
```

CI (`.github/workflows/ci.yml`) runs the same gate on every PR. A red CI is
a stop sign, not a suggestion.

## 5. Independent code review on every PR

Every PR gets a review from someone (or some agent) other than its author,
covering: correctness, regressions, edge cases, security/privacy, overlap
with sibling in-flight work, and whether tests actually prove the claim.
The author addresses findings or records why not. Self-merge without review
is not allowed, including for agent-authored PRs.

PR description must include: the design note (or a link), test evidence
(commands run and results), review notes/findings addressed, screenshots for
UI changes, and any migration or env-var changes.

## 6. Merge only on green — and only when told

Merge only when CI is green, review is complete, and the maintainer has
given the go-ahead for that merge. Opening/updating a PR is the default end
state; merging is a separate, explicit decision. Prefer squash or rebase
merges that keep `main` history linear and readable.

## 7. Production smoke test

After deploy, verify the live site, not just the dashboard: load the home
page, sign in (password and passkey if touched), run one core flow end to
end, and check `/api/health`. "Deployment Ready" is not proof the feature
works. Record what was checked in the PR or changelog.

## 8. Docs and changelog

User-visible or operator-visible changes update `README.md`/`docs/` and
`CHANGELOG.md` in the same PR. Env-var changes update `.env.example` and
`docs/DEPLOY.md` together.

## 9. Commit authorship and Vercel Hobby

On Vercel's Hobby plan with a private GitHub repo, production deployments
are blocked when the commit author is not the Vercel account owner. So:
commits that must deploy should be authored by the account that owns the
Vercel team (set `git config user.name`/`user.email` accordingly per repo),
or land an owner-authored commit on top. Check the deployment actually
went Ready — a blocked deployment fails silently from the pusher's view.

## 10. CI hygiene: no false-alarm workflows

CI that is red for reasons unrelated to the change trains everyone to
ignore red CI. Two lessons, both learned the hard way:

- **Deploy workflows are manual-only** (`workflow_dispatch`) until
  their secrets, permissions, and target are proven end to end. A
  push-triggered deploy/check workflow that cannot succeed (missing
  secrets, owner-only deploys, unconfigured environment) fails on
  every PR and drowns real failures. Promote to automatic only after
  a manual run succeeds and a maintainer approves the trigger.
- **Dependency-review action needs GitHub Advanced Security on
  private repos.** `actions/dependency-review-action` is unsupported
  on private repositories without paid GHAS — adding it there makes
  every PR red for a billing reason, not a code reason. On private
  repos, remove/skip it (keep the checks that do run: lint,
  typecheck, tests, build, secret scanning) and say why in a comment.
  On public repos it works and is welcome. "Keep it free, make it
  pass" beats a permanently red gate nobody reads.

## 11. Security-sensitive work

Auth, passkeys, agent tokens, tool execution, file upload, and provider
URLs get: a threat model (above), server-side enforcement (never trust the
client bundle to hide anything), audit-log entries, rate limits, tests that
prove denial for unauthorized callers, and a second reviewer where
possible. See `docs/AI_GOVERNANCE.md` for the AI-specific rules.
