/**
 * Admin-only documentation content. SERVER-ONLY module: it is imported
 * only by admin route handlers/pages after a role check, so this text
 * never enters the client bundle served to non-admins. Do not import
 * this file from any client component.
 */
export const ADMIN_DOCS = [
  {
    slug: "operations",
    title: "Operations runbook",
    body: "Check /api/health, review the audit log daily, rotate provider keys quarterly, and follow docs/SDLC.md for every change. Registration policy: ALLOW_SIGNUP. First account is admin.",
  },
  {
    slug: "agents",
    title: "Agent tokens",
    body: "Create agent users and scoped tokens from the admin API. Tokens are hashed at rest, expiring, and revocable; scope them to one namespace and the fewest scopes that work, rotate before expiry, and share secrets only via the per-agent vault with owner recovery wrap (docs/MCP.md).",
  },
  {
    slug: "incidents",
    title: "Incident notes",
    body: "On suspected key leakage: revoke agent tokens, rotate provider keys, force re-login by deleting all session rows (sessions are random tokens stored only as hashes, so there is no signing secret to rotate), then review the audit log for the exposure window.",
  },
] as const;
