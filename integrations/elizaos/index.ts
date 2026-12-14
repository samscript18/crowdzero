import { CrowdZeroClient } from "../client";
export interface CrowdZeroOptions {
  baseUrl: string;
  fetcher?: typeof fetch;
}
export function createCrowdZeroPlugin(options: CrowdZeroOptions) {
  const client = new CrowdZeroClient(options.baseUrl, options.fetcher);
  const specs = [
    {
      name: "CROWDZERO_CONSENSUS",
      description:
        "Read raw and reputation-weighted consensus. Specify an asset such as $BTC.",
      run: (text: string) => {
        const m =
          text.match(/\$([A-Za-z][A-Za-z0-9.-]{0,20})\b/) ??
          text.match(
            /(?:for|on|about|consensus)\s+([A-Za-z][A-Za-z0-9.-]{0,20})\b/i,
          );
        if (!m) throw new Error("Specify an asset, for example $BTC");
        return client.consensus(m[1].toUpperCase());
      },
      example: "Check consensus for $BTC",
    },
    {
      name: "CROWDZERO_TRADER_SCORE",
      description:
        "Read reputation, integrity and call evidence for an explicit trader ID.",
      run: (text: string) => {
        const id = text.match(/(?:trader|score)\s+#?(\d+)\b/i)?.[1];
        if (!id) throw new Error("Specify a trader ID, for example trader 123");
        return client.traderScore(Number(id));
      },
      example: "Check trader 123",
    },
    {
      name: "CROWDZERO_EXPOSURE",
      description:
        "Read theme overlap for an explicit list of followed trader IDs.",
      run: (text: string) => {
        const match = text.match(/traders?\s+([\d,\s]+)/i);
        if (!match) throw new Error("Specify IDs, for example traders 123,456");
        return client.exposure(
          match[1]
            .trim()
            .split(/[,\s]+/)
            .map(Number),
        );
      },
      example: "Check exposure for traders 123,456",
    },
    {
      name: "CROWDZERO_SIGNAL_RECORD",
      description:
        "Read the public proof record with sample sizes and uncertainty.",
      run: (text: string) =>
        client.signalRecord(
          (text.match(/\b(1D|7D|30D)\b/i)?.[1].toUpperCase() ?? "7D") as
            "1D" | "7D" | "30D",
        ),
      example: "Show the 7D signal record",
    },
  ];
  return {
    name: "crowdzero",
    description: "Evidence checks for social trading.",
    actions: specs.map((spec) => ({
      name: spec.name,
      similes: [],
      description: spec.description,
      validate: async () => true,
      handler: async (
        _runtime: unknown,
        message: { content: { text?: string } },
        _state: unknown,
        _options: unknown,
        callback?: (content: { text: string }) => Promise<unknown>,
      ) => {
        try {
          const evidence = await spec.run(message.content.text ?? "");
          await callback?.({ text: JSON.stringify(evidence) });
          return {
            success: true,
            text: "CROWDZERO evidence retrieved",
            data: { evidenceJson: JSON.stringify(evidence) },
          };
        } catch (e) {
          await callback?.({
            text: e instanceof Error ? e.message : "Evidence unavailable",
          });
          return {
            success: false,
            error: e instanceof Error ? e.message : "Evidence unavailable",
          };
        }
      },
      examples: [
        [
          { name: "user", content: { text: spec.example } },
          {
            name: "agent",
            content: {
              text: "Checking the evidence and its coverage.",
              actions: [spec.name],
            },
          },
        ],
      ],
    })),
    services: [],
    providers: [],
  };
}
export default createCrowdZeroPlugin;
