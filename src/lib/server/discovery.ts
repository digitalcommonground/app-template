/**
 * Public agent discovery, generated from code so it cannot drift from
 * the tool registry: GET /llms.txt (plain text) and
 * GET /.well-known/mcp.json (machine-readable). Contains no secrets —
 * tool names/schemas/scopes are public template metadata; actually
 * calling tools still requires a scoped agent token (POST /mcp).
 * Admin documentation is NOT part of discovery (adminDocs.ts stays
 * server-enforced); user documentation requires sign-in.
 */
import { config } from "./config";
import { TOOLS } from "./tools";

export function mcpDiscovery(origin: string) {
  return {
    name: config.appName,
    description:
      "Digital Common Ground app template: governed AI chat, citable knowledge base, permission-gated tools, authenticated MCP for agents.",
    mcp: {
      endpoint: `${origin}/mcp`,
      transport: "streamable-http (JSON-RPC 2.0, hand-rolled)",
      protocolVersion: "2025-03-26",
      methods: ["initialize", "ping", "tools/list", "tools/call"],
      auth: {
        type: "bearer",
        description:
          "Scoped, expiring, revocable agent token issued by an admin; hashed at rest (SHA-256), namespaced per agent, every call audit-logged. No anonymous tool access. Operator guide: docs/MCP.md in the repository.",
      },
    },
    tools: TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      namespace: t.namespace,
      requiredScope: t.requiredScope,
      requiresApproval: t.requiresApproval ?? false,
      inputSchema: t.inputSchema,
    })),
    docs: {
      agents: "AGENTS.md in the repository (operating manual, never-do list, handoff format)",
      mcpOperatorGuide: "docs/MCP.md in the repository (agent identities, scopes, expiry/rotation, approvals, per-agent vault sharing)",
      userGuide: `${origin}/api/docs/user (sign-in required)`,
      llmsTxt: `${origin}/llms.txt`,
    },
    governance:
      "Deterministic code around a probabilistic model: scope allowlist, threshold refusal, citation validation, PII redaction, caps, audit. See docs/AI_GOVERNANCE.md and governance/policy.json in the repository.",
  };
}

export function llmsTxt(origin: string): string {
  const tools = TOOLS.map(
    (t) =>
      `- ${t.name} (namespace ${t.namespace}, scope ${t.requiredScope}` +
      `${t.requiresApproval ? ", requires human approval" : ""}): ${t.description}`,
  ).join("\n");
  return `# ${config.appName}

> Digital Common Ground app template: passkey/password auth, governed
> AI chat with a citable knowledge base, permission-gated tools, and an
> authenticated MCP endpoint for agents. Deterministic code around a
> probabilistic model — scope allowlist, threshold refusal, citation
> validation, PII redaction (regex, not NER), step/token caps, audit.

## For agents

- MCP endpoint: POST ${origin}/mcp (JSON-RPC 2.0: initialize, ping,
  tools/list, tools/call). Bearer token required: scoped, revocable,
  hashed at rest, namespaced per agent. No anonymous tool access.
- Machine-readable discovery: ${origin}/.well-known/mcp.json
- Operator guide: docs/MCP.md in the repository (identities, scopes,
  expiry/rotation, approvals, per-agent vault share-to-agent pattern).
- Operating manual: AGENTS.md in the repository (SDLC, governance
  gates, never-do list, stop conditions, handoff format).
- Constitution: docs/AI_GOVERNANCE.md; machine-readable policy:
  governance/policy.json; lessons: docs/AGENTIC-AI.md;
  cryptography: docs/CRYPTOGRAPHY.md.

## Tools (least privilege; destructive tools need human approval)

${tools}

## For users

- User guide: ${origin}/api/docs/user (sign-in required) — what the
  agent can/can't do, why it refuses, privacy and model choices.
- Admin/operator documentation is admin-only and server-enforced; it
  is not listed here.
`;
}
