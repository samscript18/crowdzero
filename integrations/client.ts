export interface EvidenceResponse {
  data: unknown;
  meta: { asOf: string | null; window?: string; coverage?: unknown[] };
}
export class CrowdZeroClient {
  private base: string;
  constructor(
    baseUrl: string,
    private fetcher: typeof fetch = fetch,
  ) {
    const url = new URL(baseUrl);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      throw new Error("Use an HTTP(S) CROWDZERO origin without credentials");
    this.base = url.origin;
  }
  async read(path: string): Promise<EvidenceResponse> {
    const response = await this.fetcher(`${this.base}/api/v1/${path}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok)
      throw new Error(
        `CROWDZERO evidence unavailable (HTTP ${response.status})`,
      );
    const result = await response.json();
    if (
      !result ||
      !Object.hasOwn(result, "data") ||
      !result.meta ||
      !Object.hasOwn(result.meta, "asOf")
    )
      throw new Error("CROWDZERO returned an invalid evidence envelope");
    return result;
  }
  consensus(asset: string) {
    if (!/^[A-Za-z0-9._/-]{1,40}$/.test(asset))
      throw new Error("Supply an explicit asset symbol or ID");
    return this.read(`consensus/${encodeURIComponent(asset)}`);
  }
  traderScore(traderId: number) {
    if (!Number.isSafeInteger(traderId) || traderId <= 0)
      throw new Error("Supply a positive trader ID");
    return this.read(`traders/${traderId}`);
  }
  exposure(traderIds: number[]) {
    if (
      !traderIds.length ||
      traderIds.length > 200 ||
      traderIds.some((id) => !Number.isSafeInteger(id) || id <= 0)
    )
      throw new Error("Supply 1–200 positive trader IDs");
    return this.read(`exposure?traderIds=${[...new Set(traderIds)].join(",")}`);
  }
  signalRecord(window: "1D" | "7D" | "30D" = "7D") {
    if (!["1D", "7D", "30D"].includes(window))
      throw new Error("Invalid return window");
    return this.read(`proof?window=${window}`);
  }
}
