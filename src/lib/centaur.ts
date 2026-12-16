import { syncDataStep } from "./durable-sync";
import { requireCentaurPermission } from "./centaur-permission";
import type { RawData } from "./types";
type Page<T> = {
  results?: T[];
  theses?: T[];
  meta?: {
    hasMore?: boolean;
    nextCursor?: string;
    serverTime?: string;
    appliedTimeRange?: { startTime: string; endTime: string };
  };
  [key: string]: unknown;
};
export class CentaurError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
let requests = 0;
export async function centaur<T = Record<string, unknown>>(
  path: string,
  params: Record<string, string | number | undefined> = {},
): Promise<Page<T>> {
  requireCentaurPermission("ingest");
  return syncDataStep(`centaur:${path}:${JSON.stringify(params)}`, () =>
    requestCentaur<T>(path, params),
  );
}
async function requestCentaur<T>(
  path: string,
  params: Record<string, string | number | undefined>,
): Promise<Page<T>> {
  requireCentaurPermission("ingest");
  const key = process.env.CENTAUR_API_KEY;
  if (!key) throw new Error("CENTAUR_API_KEY is not configured");
  if (++requests > 850)
    throw new Error("Sync request budget reached; resume on the next run");
  const url = new URL(`https://api.centaur.io/v2${path}`);
  for (const [k, v] of Object.entries(params))
    if (v !== undefined) url.searchParams.set(k, String(v));
  for (let attempt = 0; attempt < 3; attempt++) {
    requireCentaurPermission("ingest");
    const response = await fetch(url, {
      headers: { "x-api-key": key },
      signal: AbortSignal.timeout(30000),
      cache: "no-store",
    });
    if (response.status === 429 || response.status >= 500) {
      if (attempt < 2) {
        await new Promise((r) =>
          setTimeout(
            r,
            Math.min(
              Number(response.headers.get("retry-after") || attempt + 1) * 1000,
              10000,
            ),
          ),
        );
        continue;
      }
    }
    if (!response.ok)
      throw new CentaurError(
        response.status,
        `Centaur ${path} returned HTTP ${response.status}`,
      );
    const body = await response.json();
    if (body.success === false)
      throw new Error(`Centaur ${path} rejected the request`);
    return body.data ?? body;
  }
  throw new Error("Centaur unavailable");
}
export function resetRequestBudget() {
  requests = 0;
}
export async function pages<T>(
  path: string,
  params: Record<string, string | number | undefined> = {},
  maxPages = 100,
) {
  let cursor: string | undefined;
  let complete = false;
  const rows: T[] = [];
  for (let i = 0; i < maxPages; i++) {
    const page = await centaur<T>(path, { ...params, limit: 200, cursor });
    rows.push(...(page.results ?? []));
    if (!page.meta?.hasMore) {
      complete = true;
      break;
    }
    if (!page.meta.nextCursor)
      throw new Error(`${path}: hasMore without a cursor`);
    cursor = page.meta.nextCursor;
  }
  return { rows, complete, cursor: complete ? undefined : cursor };
}
export async function optionalFeed<T>(url: string | undefined): Promise<T[]> {
  if (!url) return [];
  return syncDataStep(`feed:${url}`, () => fetchOptionalFeed<T>(url));
}
async function fetchOptionalFeed<T>(url: string): Promise<T[]> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:")
    throw new Error("External feeds require HTTPS");
  const r = await fetch(parsed, {
    signal: AbortSignal.timeout(20000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`External data feed returned HTTP ${r.status}`);
  const data = await r.json();
  if (!Array.isArray(data))
    throw new Error("External feed must be a JSON array");
  return data as T[];
}
export function mergeRows<T extends { id: number | string }>(
  old: T[],
  fresh: T[],
): T[] {
  const map = new Map(old.map((x) => [x.id, x]));
  for (const x of fresh) map.set(x.id, x);
  return [...map.values()];
}
export type Coverage = RawData["coverage"][number];
