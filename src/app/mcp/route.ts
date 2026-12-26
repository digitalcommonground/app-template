import { jsonError, readJson } from "@/lib/server/http";
import { authenticateAgent, handleMcp } from "@/lib/server/mcp";
// Authenticated MCP endpoint for agents (Streamable HTTP style JSON-RPC).
export async function POST(req: Request) {
  try {
    const { agent, ctx } = authenticateAgent(req);
    const result = handleMcp(ctx, agent, await readJson(req));
    // Notifications get 202 Accepted with no body (MCP Streamable HTTP).
    return result === null ? new Response(null, { status: 202 }) : Response.json(result);
  } catch (e) { return jsonError(e); }
}
