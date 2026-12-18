import { mcpDiscovery } from "@/lib/server/discovery";
// Public MCP discovery: endpoint, auth, tool schemas. Calling tools
// still requires a scoped agent token; no secrets are exposed here.
export function GET(req: Request) {
  return Response.json(mcpDiscovery(new URL(req.url).origin));
}
