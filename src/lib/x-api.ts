import { createHmac, randomBytes } from "node:crypto";

const enc = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );

export type XOAuth1Credentials = {
  apiKey: string;
  apiKeySecret: string;
  accessToken: string;
  accessTokenSecret: string;
};

export function oauth1Authorization(
  method: string,
  url: string,
  credentials: XOAuth1Credentials,
  now = Date.now(),
  nonce = randomBytes(18).toString("hex"),
) {
  const u = new URL(url);
  const params: [string, string][] = [
    ...u.searchParams.entries(),
    ["oauth_consumer_key", credentials.apiKey],
    ["oauth_nonce", nonce],
    ["oauth_signature_method", "HMAC-SHA1"],
    ["oauth_timestamp", String(Math.floor(now / 1000))],
    ["oauth_token", credentials.accessToken],
    ["oauth_version", "1.0"],
  ];
  const normalized = params
    .map(([k, v]) => [enc(k), enc(v)] as const)
    .sort(([ak, av], [bk, bv]) => ak.localeCompare(bk) || av.localeCompare(bv))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const base = [
    method.toUpperCase(),
    enc(`${u.origin}${u.pathname}`),
    enc(normalized),
  ].join("&");
  const key = `${enc(credentials.apiKeySecret)}&${enc(credentials.accessTokenSecret)}`;
  const signature = createHmac("sha1", key).update(base).digest("base64");
  const headerParams: Record<string, string> = Object.fromEntries(
    params.filter(([k]) => k.startsWith("oauth_") && k !== "oauth_signature"),
  );
  headerParams.oauth_signature = signature;
  return `OAuth ${Object.entries(headerParams)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${enc(k)}="${enc(v)}"`)
    .join(", ")}`;
}

export function oauth1Credentials(
  env: Record<string, string | undefined>,
): XOAuth1Credentials | null {
  const values = [
    env.X_API_KEY,
    env.X_API_KEY_SECRET,
    env.X_ACCESS_TOKEN,
    env.X_ACCESS_TOKEN_SECRET,
  ];
  if (values.every((v) => !v?.trim())) return null;
  if (values.some((v) => !v?.trim()))
    throw new Error("All four X OAuth 1.0a credentials are required");
  return {
    apiKey: values[0]!,
    apiKeySecret: values[1]!,
    accessToken: values[2]!,
    accessTokenSecret: values[3]!,
  };
}

export type XPublisher = {
  fetcher?: typeof fetch;
  credentials: XOAuth1Credentials | null;
  bearerToken?: string;
  mediaBearerToken?: string;
  appUrl: string;
};

export class XAmbiguousError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "XAmbiguousError";
  }
}

export async function publishXPost(
  options: XPublisher,
  input: { text: string; cardPath?: string },
) {
  const fetcher = options.fetcher ?? fetch;
  const postUrl = "https://api.x.com/2/tweets";
  if (!options.credentials && !options.bearerToken)
    throw new Error("X publishing credentials are not configured");
  const headers = (url: string, method: string) => ({
    authorization: options.credentials
      ? oauth1Authorization(method, url, options.credentials)
      : `Bearer ${options.bearerToken}`,
    "content-type": "application/json",
  });
  let mediaId: string | undefined;
  if (input.cardPath) {
    if (!options.mediaBearerToken)
      throw new Error(
        "X_USER_ACCESS_TOKEN with media.write is required for image posts",
      );
    const cardUrl = new URL(input.cardPath, options.appUrl);
    if (cardUrl.origin !== new URL(options.appUrl).origin)
      throw new Error("X card URL must use APP_URL origin");
    const card = await fetcher(cardUrl, { signal: AbortSignal.timeout(15000) });
    if (!card.ok) throw new Error(`X card render failed (${card.status})`);
    const bytes = new Uint8Array(await card.arrayBuffer());
    if (!bytes.length || bytes.length > 5 * 1024 * 1024)
      throw new Error("X share card must be between 1 byte and 5 MB");
    const upload = await fetcher("https://api.x.com/2/media/upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${options.mediaBearerToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        media: Buffer.from(bytes).toString("base64"),
        media_category: "tweet_image",
      }),
      signal: AbortSignal.timeout(30000),
    });
    const uploaded = await upload.json();
    if (!upload.ok || typeof uploaded?.data?.id !== "string")
      throw new Error(`X media upload failed (${upload.status})`);
    mediaId = uploaded.data.id;
  }
  const response = await fetcher(postUrl, {
    method: "POST",
    headers: headers(postUrl, "POST"),
    body: JSON.stringify({
      text: input.text,
      ...(mediaId ? { media: { media_ids: [mediaId] } } : {}),
    }),
    signal: AbortSignal.timeout(20000),
  });
  const body = await response.json().catch(() => null);
  if (response.status === 429)
    return {
      status: "rate_limited" as const,
      retryAfter: Number(response.headers.get("retry-after")) || 60,
    };
  if (!response.ok) {
    if (response.status >= 500)
      throw new XAmbiguousError(
        `X post outcome is ambiguous (${response.status})`,
      );
    throw new Error(`X post failed (${response.status})`);
  }
  if (typeof body?.data?.id !== "string")
    throw new XAmbiguousError("X accepted request without returning a post ID");
  return { status: "sent" as const, postId: body.data.id };
}
