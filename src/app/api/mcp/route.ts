import { withCentaurRequest } from "@/lib/centaur-permission";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { runTool } from "@/lib/integrations";
import { rateLimit } from "@/lib/rate-limit";
export const dynamic = "force-dynamic";
async function handle(request: Request) {
  try {
    const quota = await rateLimit(request, "mcp", 30);
    if (!quota.allowed)
      return Response.json(
        { error: "Rate limit exceeded" },
        { status: 429, headers: { "retry-after": String(quota.retryAfter) } },
      );
  } catch {
    return Response.json(
      { error: "Rate limiter unavailable" },
      { status: 503 },
    );
  }
  const server = new McpServer({ name: "crowdzero", version: "0.1.0" });
  const w = z.enum(["1D", "7D", "30D"]).optional();
  const register = (
    name: string,
    description: string,
    inputSchema: Record<string, z.ZodTypeAny>,
  ) =>
    server.registerTool(name, { description, inputSchema }, async (args) => {
      try {
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(await runTool(name, args)),
            },
          ],
        };
      } catch (e) {
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: e instanceof Error ? e.message : "Tool failed",
            },
          ],
        };
      }
    });
  register(
    "get_trader_score",
    "Read reputation, integrity and specialist scores.",
    { traderId: z.number().int().positive(), window: w },
  );
  register(
    "get_consensus",
    "Read raw and reputation-weighted consensus with thesis evidence.",
    { asset: z.string().min(1).max(80), window: w },
  );
  register(
    "check_exposure",
    "Check theme overlap. Units are counts of positions.",
    { traderIds: z.array(z.number().int().positive()).max(100) },
  );
  register("get_signal_record", "Read backtests, samples and uncertainty.", {
    kind: z.string().max(80).optional(),
    window: w,
  });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } catch {
    return Response.json({ error: "MCP request failed" }, { status: 500 });
  }
}
export async function GET() {
  return Response.json(
    { error: "Use an MCP Streamable HTTP client with POST" },
    { status: 405, headers: { allow: "POST" } },
  );
}

export async function POST(request: Request) {
  return withCentaurRequest(request, () => handle(request));
}
