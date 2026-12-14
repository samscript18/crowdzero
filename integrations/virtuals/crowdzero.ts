import { CrowdZeroClient } from "../client";
export function crowdzeroFunctions(
  baseUrl: string,
  fetcher: typeof fetch = fetch,
) {
  const client = new CrowdZeroClient(baseUrl, fetcher);
  const specs = [
    {
      name: "crowdzero_consensus",
      description:
        "Read source-backed asset consensus before considering a trade.",
      args: [
        {
          name: "asset",
          description: "Asset symbol, for example BTC",
          type: "string",
        },
      ],
      run: (a: Record<string, string>) => client.consensus(a.asset),
    },
    {
      name: "crowdzero_trader_score",
      description: "Read reputation and integrity for a trader.",
      args: [
        {
          name: "traderId",
          description: "Positive numeric Centaur trader ID",
          type: "string",
        },
      ],
      run: (a: Record<string, string>) =>
        client.traderScore(Number(a.traderId)),
    },
    {
      name: "crowdzero_exposure",
      description: "Read theme overlap; units are position counts.",
      args: [
        {
          name: "traderIds",
          description: "Comma-separated positive trader IDs",
          type: "string",
        },
      ],
      run: (a: Record<string, string>) =>
        client.exposure((a.traderIds ?? "").split(",").map(Number)),
    },
    {
      name: "crowdzero_signal_record",
      description: "Read historical accuracy, sample sizes and intervals.",
      args: [{ name: "window", description: "1D, 7D or 30D", type: "string" }],
      run: (a: Record<string, string>) =>
        client.signalRecord((a.window ?? "7D") as "1D" | "7D" | "30D"),
    },
  ];
  return specs.map((s) => ({
    name: s.name,
    description: s.description,
    args: s.args,
    executable: async (args: Record<string, string>) => {
      try {
        return {
          status: "done" as const,
          feedback: JSON.stringify(await s.run(args)),
        };
      } catch {
        return {
          status: "failed" as const,
          feedback:
            "CROWDZERO evidence unavailable; do not infer consensus or accuracy.",
        };
      }
    },
  }));
}
export function crowdzeroConsensus(baseUrl: string) {
  return crowdzeroFunctions(baseUrl)[0];
}
/** Pass the GAME SDK exports from the consuming agent project. */
export function createGameTools(
  sdk: {
    GameFunction: new (options: {
      name: string;
      description: string;
      args: { name: string; description: string; type: string }[];
      executable: (args: Record<string, string>) => Promise<unknown>;
    }) => unknown;
    ExecutableGameFunctionResponse: new (
      status: unknown,
      feedback: string,
    ) => unknown;
    ExecutableGameFunctionStatus: { Done: unknown; Failed: unknown };
  },
  baseUrl: string,
  fetcher: typeof fetch = fetch,
) {
  return crowdzeroFunctions(baseUrl, fetcher).map(
    (definition) =>
      new sdk.GameFunction({
        ...definition,
        executable: async (args) => {
          const result = await definition.executable(args);
          return new sdk.ExecutableGameFunctionResponse(
            result.status === "done"
              ? sdk.ExecutableGameFunctionStatus.Done
              : sdk.ExecutableGameFunctionStatus.Failed,
            result.feedback,
          );
        },
      }),
  );
}
