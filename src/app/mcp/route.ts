import { jsonError, readJson } from "@/lib/server/http";
import { authenticateAgent, handleMcp } from "@/lib/server/mcp";
// Authenticated MCP endpoint for agents (Streamable HTTP style JSON-RPC).
export async function POST(req: Request) {
  try {
    const { agent, ctx } = authenticateAgent(req);
    return Response.json(handleMcp(ctx, agent, await readJson(req)));
  } catch (e) { return jsonError(e); }
}
