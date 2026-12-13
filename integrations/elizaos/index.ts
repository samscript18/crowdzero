/** Install this module in your elizaOS agent project (@elizaos/core v1 API). */
export interface CrowdZeroOptions {
  baseUrl: string;
}
export function createCrowdZeroPlugin(options: CrowdZeroOptions) {
  const read = async (path: string) => {
    const r = await fetch(
      `${options.baseUrl.replace(/\/$/, "")}/api/v1/${path}`,
      { signal: AbortSignal.timeout(15000) },
    );
    if (!r.ok) throw new Error(`CROWDZERO returned ${r.status}`);
    return r.json();
  };
  return {
    name: "crowdzero",
    description: "Evidence and reputation checks for social trading.",
    actions: [
      {
        name: "CROWDZERO_CONSENSUS",
        similes: ["CHECK_PROVEN_TRADERS", "CROWDZERO_TRUST_CHECK"],
        description:
          "Inspect raw and reputation-weighted asset consensus before considering a trade. Use an explicit asset symbol in the message.",
        validate: async () => true,
        handler: async (
          _runtime: unknown,
          message: { content: { text?: string } },
          _state: unknown,
          _options: unknown,
          callback?: (content: { text: string }) => Promise<unknown>,
        ) => {
          const text = message.content.text ?? "",
            match =
              text.match(/\$([A-Za-z][A-Za-z0-9.-]{0,14})\b/) ??
              text.match(
                /(?:for|on|about|consensus)\s+([A-Za-z][A-Za-z0-9.-]{0,14})\b/i,
              );
          if (!match) {
            await callback?.({
              text: "Specify an asset, for example: Check CROWDZERO consensus for $BTC.",
            });
            return false;
          }
          try {
            const data = await read(
              `consensus/${encodeURIComponent(match[1].toUpperCase())}`,
            );
            await callback?.({ text: JSON.stringify(data) });
            return true;
          } catch (e) {
            await callback?.({
              text:
                e instanceof Error
                  ? e.message
                  : "Evidence unavailable; do not infer consensus.",
            });
            return false;
          }
        },
        examples: [
          [
            {
              name: "user",
              content: { text: "Check CROWDZERO consensus for $BTC" },
            },
            {
              name: "agent",
              content: {
                text: "I will inspect reputation-weighted consensus and its evidence.",
                action: "CROWDZERO_CONSENSUS",
              },
            },
          ],
        ],
      },
    ],
    services: [],
    providers: [],
  };
}
export default createCrowdZeroPlugin;
