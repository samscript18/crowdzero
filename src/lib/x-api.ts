export type XPublisher = {
  fetcher?: typeof fetch;
  userAccessToken: string;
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
  input: { text: string; cardPath?: string; idempotencyKey?: string },
) {
  const fetcher = options.fetcher ?? fetch;
  const postUrl = "https://api.x.com/2/tweets";
  if (!options.userAccessToken)
    throw new Error("X OAuth 2 user token is required for API v2 publishing");
  let mediaId: string | undefined;
  if (input.cardPath) {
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
        authorization: `Bearer ${options.userAccessToken}`,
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
    headers: {
      authorization: `Bearer ${options.userAccessToken}`,
      "content-type": "application/json",
      ...(input.idempotencyKey
        ? { "idempotency-key": input.idempotencyKey }
        : {}),
    },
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
