# Scoped invites — share one page, not the whole account

How to let someone in to **one** private thing — a links page, a
shared collection, a single document — without giving them an account
that can wander the rest of the app. Audience: the operator adding
invites to an app built from this template, and the agent building it.

**Honest status: pattern, not shipped code.** This template does not
implement scoped invites yet. This doc is the design to build from —
the same shape as the agent-token rules in `docs/MCP.md`, applied to
humans. Do not claim the capability in UI copy until it exists with
tests.

## The problem

Private pages are usually gated by "signed in or not." That forces a
bad choice when you want to share one page: make it public, share
your own login (never), or create a full account for the guest — who
can then reach every other private route. The fix is an identity
whose **scope is the point**: this person, this page, read-only,
until revoked or expired.

Worked example that motivated this pattern: a personal site whose
`/links` page sits behind passkey sign-in. The owner wants to invite
one person to only that page — no other private pages, no admin.

## The model in one paragraph

An admin creates an **invite**: a label (who it is for), one fixed
scope (e.g. `links:read`), and an expiry (default 7 days). The invite
secret is high-entropy, **single-use**, shown once, and stored only
as a hash. Redeeming it creates a scoped session (or scoped account)
bound to that invite. **Authorization is server-enforced on every
route**: the scoped session can read its one page and gets 403/404
everywhere else private. Admin can revoke the invite before
redemption and revoke access after it, instantly, invalidating
sessions. Every step is audit-logged without secret values.

## 1. Create the invite (admin)

- Fields: `label` (who/what it is for — shown in audit and the admin
  list; keep it minimal, it lands in logs, and never render it on the
  invitee landing page), `scope` (exactly one narrow scope; see §6),
  `resourceId`/`ownerId` (the specific thing the scope applies to —
  a scope string alone does not stop a guest reading another owner's
  page by changing a route parameter), `expiresAt` (default 7 days,
  mandatory, capped at 30 days — an invite must die on its own).
- Generate the secret with a CSPRNG, ≥128 bits (e.g. 32 random bytes,
  base64url). Show the invite link/code **once**; store only its
  SHA-256 hash, the same rule as agent tokens (`docs/MCP.md` §1).
  The server can never show it again — lost means revoke + reissue.
- Audit `invite_created` with label, scope, expiry, actor. Never the
  secret, never the hash.

## 2. Redeem it (invitee)

- Landing page explains the scope in plain words before anything is
  accepted: "You have access to the links page only." No surprise
  accounts, no silent scope creep.
- **GET never redeems.** The landing-page GET only renders the scope
  explanation; redemption happens on an explicit POST confirm.
  Single-use links get burned by email/chat link scanners and
  prefetchers otherwise. The invite secret in a URL is the deliberate
  exception to "no keys in URLs" (`AGENTS.md`): mitigate with POST
  redemption, stripping the secret from URL/history after load,
  `Referrer-Policy: no-referrer`, and `Cache-Control: no-store` on
  the landing page and the scoped page.
- Redemption is **single-use and atomic**: mark redeemed in the same
  transaction that creates the session/account, so two parallel
  redemptions cannot both succeed. The invite is a bearer credential:
  whoever redeems *is* the guest — the label is not identity proof,
  and audit records the invite, not a verified person.
- Prefer binding to a real credential: passkey registration for the
  invitee, so return visits are phishing-resistant and revocable per
  person. Fallback: magic link / session cookie carrying the same
  scope. Either way the resulting identity is **scoped**, not a
  normal user with pages hidden in the UI.
- Uniform error for invalid, expired, revoked, and already-used
  invites — redemption must not be an oracle for which invites exist.
- Rate-limit redemption attempts per IP (and globally); per-invite
  limits need a non-secret invite id in the link (`id.secret` format)
  since hash-only lookup cannot attribute failed guesses. Audit
  failures by category, never by submitted value.
- Session basics: scoped session cookie `HttpOnly; Secure;
  SameSite=Lax` (or stricter), rotate the session id on redemption
  (fixation), and CSRF protection on the redemption POST and on
  admin create/revoke — all cookie-authenticated state changes.

## 3. Enforce scope server-side, every route

This is the whole ballgame. A scoped session is a distinct principal
type (or a user row with a non-null scope set), and **every** private
route checks it in code:

```text
requireScope(session, "links:read", resourceId)  // the one allowed page
requireFullUser(session)              // everything else private
requireAdmin(session)                 // admin area, as today
```

Scope **and** resource binding are checked together: the guest reads
the owner's links page named in the invite, not any links page a
route parameter can name (IDOR).

- Deny by default: a new private route added later must not silently
  become reachable by scoped sessions. Make the full-user check the
  default for private routes and the scoped allowance the explicit
  exception, listed in one place.
- 403 vs 404: pick one and be consistent. 404 hides existence; 403 is
  clearer for a guest who followed a stale bookmark. Either is fine;
  leaking data in the error body is not.
- APIs count. If the page fetches JSON, that endpoint carries the
  same scope check as the page. Static assets, search, exports, and
  MCP/tools are routes too — scoped humans get none of them unless
  the scope says so.
- Never trust client hiding. Removing nav links is cosmetics; the
  server check is the control. Tests must call the routes directly.

## 4. Revoke and expire

- **Revoke invite** (pre-redemption): the secret stops working
  immediately; audit `invite_revoked`.
- **Revoke access** (post-redemption): disable the scoped identity,
  invalidate its sessions server-side, and disable any passkey
  credential bound at redemption — a cookie the browser still holds
  must stop working on the next request, not at its natural expiry.
  Audit `access_revoked`. Honest limit: revoke stops future access;
  anything the guest already saw or copied stays seen.
- **Expiry is mandatory** for both the invite (default 7 days, max
  30) and the granted access (default 90 days after redemption, max
  365, admin-extendable) — same rule as agent tokens (`docs/MCP.md`).
  Forgotten guests age out, not accumulate.
- Admin UI lists invites and scoped guests: label, scope, status
  (pending / redeemed / expired / revoked), expiry, revoke buttons.
  No secret values, ever, after creation.

## 5. Audit

Log events, never contents: `invite_created`, `invite_redeemed`,
`invite_revoked`, `access_revoked`, `redemption_failed` (category
only), each with timestamp, label, scope, and actor. Do not log the
invite secret, session tokens, or the shared page's contents. This
mirrors the audit rules in `AGENTS.md` and `docs/MCP.md`.

## 6. Scope discipline

- One scope per invite, named `resource:action` (`links:read`).
  Read-only unless there is a real reason; write scopes for guests
  need their own design note and threat model (`docs/SDLC.md`).
- Do not generalize silently. Adding a second scope later is a
  deliberate change: new scope string, new route checks, new tests,
  docs updated — not a free-text scope field an admin can typo into
  `*`.
- Scoped guests are not agents and not users: no MCP token, no agent
  vault, no knowledge-base access, no model spend, unless a scope
  explicitly grants it. Keep the three identity types separate
  (human user / scoped guest / agent), as with agent identities.

## 7. Threat model (minimum)

| Threat | Control |
| --- | --- |
| Invite link forwarded/leaked before use | Single-use, short expiry, label + audit so the owner notices; revoke + reissue |
| Brute-forcing invite secrets | ≥128-bit entropy, hash at rest, rate limits, uniform errors |
| Guest probing other private routes | Server-side scope check on every route, deny-by-default, isolation tests |
| Guest session stolen | Short session life, server-side invalidation on revoke, passkey binding preferred |
| Admin creates over-broad invite | Fixed scope enum, no wildcard, expiry mandatory |
| Secrets in logs/audit/URLs | Hash at rest, shown once, audit ids/labels only; GET never redeems, POST confirm, strip secret from URL/history, `Referrer-Policy: no-referrer` + `Cache-Control: no-store` |
| Link scanners/prefetchers burn the invite | Landing GET is non-consuming; only explicit POST redeems |
| Guest reads another owner's resource (IDOR) | Invite binds scope + resource/owner id, checked together on every route |
| CSRF / session fixation | CSRF tokens on redemption + admin actions; rotate session id on redemption; `HttpOnly; Secure; SameSite` cookie |

## 8. Tests that prove it

Ship these with the feature; a scoped invite without isolation tests
is a claim, not a control:

- Scope isolation: scoped session reads its page (200) and is denied
  (403/404) on every other private route and API, called directly;
  cross-owner access to the same resource type is denied (IDOR).
- Single-use: second redemption fails, including concurrent attempts;
  a scanner-style GET of the landing page does not consume the invite.
- CSRF protection on redemption and admin create/revoke; `no-store`
  headers on landing and scoped pages.
- Expiry: invite past `expiresAt` fails with the uniform error;
  granted access past its expiry is denied.
- Revoke: revoked invite cannot redeem; revoked access invalidates
  live sessions on the next request.
- Hash at rest: stored row contains no usable secret; the raw secret
  appears in no log or audit row.
- Uniform errors + rate limiting on redemption failures.
- Admin-only creation/revocation; scoped guest cannot create invites.

## 9. Checklist for adding it to an app

1. Design note + threat model first (`docs/SDLC.md`); name the one
   scope and the routes it opens.
2. Schema: invites (hash, label, scope, expiry, status, redeemed-by)
   and scoped identities/sessions; migrations in the same PR.
3. Route guards: full-user by default, scoped exception explicit.
4. Admin UI (create/list/revoke) + invitee landing with plain scope
   copy.
5. Audit events; rate limits; uniform redemption errors.
6. Tests from §8; docs + changelog in the same PR; honest UI copy
   about what the guest can and cannot see.
