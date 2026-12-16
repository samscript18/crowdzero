import { createHmac, randomBytes } from "node:crypto";
import { requireCentaurPermission } from "./centaur-permission";
export type OAuth1Credentials = {
  consumerKey: string;
  consumerSecret: string;
  accessToken: string;
  accessTokenSecret: string;
};
export type XPublisher = {
  fetcher?: typeof fetch;
  userAccessToken?: string;
  oauth1?: OAuth1Credentials;
  appUrl: string;
};
const encode = (s: string) =>
  encodeURIComponent(s).replace(
    /[!'()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
export function oauth1Authorization(
  url: string,
  method: string,
  credentials: OAuth1Credentials,
  options: { nonce?: string; timestamp?: string; form?: URLSearchParams } = {},
) {
  const oauth: Record<string, string> = {
    oauth_consumer_key: credentials.consumerKey,
    oauth_token: credentials.accessToken,
    oauth_nonce: options.nonce || randomBytes(24).toString("hex"),
    oauth_timestamp: options.timestamp || String(Math.floor(Date.now() / 1000)),
    oauth_signature_method: "HMAC-SHA1",
  };
  const parsed = new URL(url),
    pairs = [
      ...parsed.searchParams,
      ...(options.form || []),
      ...Object.entries(oauth),
    ]
      .map(([k, v]) => [encode(k), encode(v)])
      .sort((a, b) =>
        a[0] < b[0]
          ? -1
          : a[0] > b[0]
            ? 1
            : a[1] < b[1]
              ? -1
              : a[1] > b[1]
                ? 1
                : 0,
      );
  const base = [
    method.toUpperCase(),
    encode(parsed.origin + parsed.pathname),
    encode(pairs.map(([k, v]) => k + "=" + v).join("&")),
  ].join("&");
  oauth.oauth_signature = createHmac(
    "sha1",
    encode(credentials.consumerSecret) +
      "&" +
      encode(credentials.accessTokenSecret),
  )
    .update(base)
    .digest("base64");
  return (
    "OAuth " +
    Object.entries(oauth)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${encode(k)}="${encode(v)}"`)
      .join(", ")
  );
}
export function xPublishingOptions(
  env: Record<string, string | undefined> = process.env,
): XPublisher {
  if (env.X_PUBLISH_AUTH_MODE === "oauth1") {
    const oauth1 = {
      consumerKey: env.X_PUBLISH_CONSUMER_KEY || "",
      consumerSecret: env.X_PUBLISH_CONSUMER_SECRET || "",
      accessToken: env.X_PUBLISH_ACCESS_TOKEN || "",
      accessTokenSecret: env.X_PUBLISH_ACCESS_TOKEN_SECRET || "",
    };
    if (Object.values(oauth1).some((v) => !v))
      throw Error("Legacy X publishing credentials are incomplete");
    return { oauth1, appUrl: env.APP_URL || "http://localhost:3000" };
  }
  if (env.X_PUBLISH_AUTH_MODE && env.X_PUBLISH_AUTH_MODE !== "oauth2")
    throw Error("Invalid X publishing authentication mode");
  if (!env.X_USER_ACCESS_TOKEN)
    throw Error("X publishing requires an OAuth 2 user-context token");
  return {
    userAccessToken: env.X_USER_ACCESS_TOKEN,
    appUrl: env.APP_URL || "http://localhost:3000",
  };
}
export class XAmbiguousError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "XAmbiguousError";
  }
}
export function xRetryAfter(response: Response, now = Date.now()) {
  const retry = response.headers.get("retry-after");
  const seconds = retry ? Number(retry) : NaN;
  const date = retry && !Number.isFinite(seconds) ? Date.parse(retry) : NaN;
  const reset = Number(response.headers.get("x-rate-limit-reset")) * 1000;
  const dates = [
    Number.isFinite(seconds) ? now + seconds * 1000 : 0,
    Number.isFinite(date) ? date : 0,
    Number.isFinite(reset) ? reset : 0,
  ].filter((time) => time > now);
  return dates.length
    ? Math.max(1, Math.ceil((Math.max(...dates) - now) / 1000))
    : 60;
}
export async function publishXPost(
  options: XPublisher,
  input: { text: string; cardPath?: string; idempotencyKey?: string },
) {
  requireCentaurPermission("publish");
  const fetcher = options.fetcher || fetch,
    legacy = options.oauth1;
  if (!legacy && !options.userAccessToken)
    throw Error("X publishing requires a user-context credential");
  let mediaId: string | undefined;
  if (input.cardPath) {
    const cardUrl = new URL(input.cardPath, options.appUrl);
    if (cardUrl.origin !== new URL(options.appUrl).origin)
      throw Error("X card URL must use APP_URL origin");
    const card = await fetcher(cardUrl, {
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
    if (!card.ok) throw Error(`X card render failed (${card.status})`);
    const bytes = new Uint8Array(await card.arrayBuffer());
    if (!bytes.length || bytes.length > 5 * 1024 * 1024)
      throw Error("X share card must be between 1 byte and 5 MB");
    const uploadUrl = legacy
      ? "https://upload.x.com/1.1/media/upload.json"
      : "https://api.x.com/2/media/upload";
    const form = new FormData();
    if (legacy) {
      form.set("media", new Blob([bytes], { type: "image/png" }), "report.png");
      form.set("media_category", "tweet_image");
    }
    requireCentaurPermission("publish");
    const upload = await fetcher(uploadUrl, {
      method: "POST",
      redirect: "error",
      headers: legacy
        ? { authorization: oauth1Authorization(uploadUrl, "POST", legacy) }
        : {
            authorization: `Bearer ${options.userAccessToken}`,
            "content-type": "application/json",
          },
      body: legacy
        ? form
        : JSON.stringify({
            media: Buffer.from(bytes).toString("base64"),
            media_category: "tweet_image",
          }),
      signal: AbortSignal.timeout(30000),
    });
    if (upload.status === 429)
      return {
        status: "rate_limited" as const,
        retryAfter: xRetryAfter(upload),
      };
    const uploaded = await upload.json().catch(() => null);
    const id = legacy ? uploaded?.media_id_string : uploaded?.data?.id;
    if (!upload.ok || typeof id !== "string" || !id.trim())
      throw Error(`X media upload failed (${upload.status})`);
    const processing =
      uploaded?.data?.processing_info || uploaded?.processing_info;
    if (processing && processing.state !== "succeeded")
      throw Error("X media is not ready; no post was attempted");
    mediaId = id;
  }
  const postUrl = legacy
    ? "https://api.x.com/1.1/statuses/update.json"
    : "https://api.x.com/2/tweets";
  const form = new URLSearchParams({ status: input.text });
  if (mediaId) form.set("media_ids", mediaId);
  requireCentaurPermission("publish");
  let response: Response;
  try {
    response = await fetcher(postUrl, {
      method: "POST",
      redirect: "error",
      headers: {
        authorization: legacy
          ? oauth1Authorization(postUrl, "POST", legacy, { form })
          : `Bearer ${options.userAccessToken}`,
        "content-type": legacy
          ? "application/x-www-form-urlencoded"
          : "application/json",
        ...(input.idempotencyKey
          ? { "idempotency-key": input.idempotencyKey }
          : {}),
      },
      body: legacy
        ? form.toString()
        : JSON.stringify({
            text: input.text,
            ...(mediaId ? { media: { media_ids: [mediaId] } } : {}),
          }),
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new XAmbiguousError(
      "X post outcome is unknown after a transport failure",
    );
  }
  if (response.status === 429)
    return {
      status: "rate_limited" as const,
      retryAfter: xRetryAfter(response),
    };
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    if (
      response.status >= 500 ||
      (response.status >= 300 && response.status < 400)
    )
      throw new XAmbiguousError(
        `X post outcome is ambiguous (${response.status})`,
      );
    throw Error(`X post failed (${response.status})`);
  }
  const id = legacy ? body?.id_str : body?.data?.id;
  if (typeof id !== "string" || !id.trim())
    throw new XAmbiguousError("X accepted request without returning a post ID");
  return { status: "sent" as const, postId: id };
}
