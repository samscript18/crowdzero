import { withCentaurLocalTool } from "../src/lib/centaur-permission";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { runTool } from "../src/lib/integrations";
const server = new McpServer({ name: "crowdzero", version: "0.1.0" }),
  window = z.enum(["1D", "7D", "30D"]).optional();
const schemas: Record<string, Record<string, z.ZodType>> = {
  get_trader_score: { traderId: z.number(), window },
  get_consensus: { asset: z.string(), window },
  check_exposure: { traderIds: z.array(z.number()) },
  get_signal_record: { kind: z.string().optional(), window },
};
for (const [name, schema] of Object.entries(schemas)) {
  server.registerTool(
    name,
    { inputSchema: schema },
    async (args: Record<string, unknown>) => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(
            await withCentaurLocalTool(() => runTool(name, args)),
          ),
        },
      ],
    }),
  );
}
await server.connect(new StdioServerTransport());
