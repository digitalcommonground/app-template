import { llmsTxt } from "@/lib/server/discovery";
// Public plain-text discovery for agents (no secrets; see discovery.ts).
export function GET(req: Request) {
  return new Response(llmsTxt(new URL(req.url).origin), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
