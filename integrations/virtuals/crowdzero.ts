/** GAME custom-function definition. Bind executable to your GAME SDK function runner. */
export function crowdzeroConsensus(baseUrl: string) {
  return {
    name: "crowdzero_consensus",
    description:
      "Read social-trading consensus, reputation evidence and coverage before a trade.",
    args: [
      {
        name: "asset",
        description: "Asset symbol such as BTC or SOL",
        type: "string",
      },
    ],
    executable: async (args: { asset: string }) => {
      try {
        const r = await fetch(
          `${baseUrl.replace(/\/$/, "")}/api/v1/consensus/${encodeURIComponent(args.asset)}`,
          { signal: AbortSignal.timeout(15000) },
        );
        if (!r.ok)
          return {
            status: "failed",
            feedback: "Evidence unavailable. Do not infer trader consensus.",
          };
        return { status: "done", feedback: JSON.stringify(await r.json()) };
      } catch {
        return {
          status: "failed",
          feedback: "CROWDZERO could not be reached.",
        };
      }
    },
  };
}
