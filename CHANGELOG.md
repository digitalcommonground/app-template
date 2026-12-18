# Changelog

## Unreleased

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
