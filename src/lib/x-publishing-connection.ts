import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import type { Db } from "mongodb";
import { xPublishingOptions, type XPublisher } from "./x-api";
export const publishingScopes = [
  "tweet.read",
  "tweet.write",
  "users.read",
  "media",
  "offline.access",
];
export const stateCookieName = "crowdzero_x_publishing";
export const hashPublishingState = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function publishingOrigin() {
  const url = new URL(
    process.env.BETTER_AUTH_URL ||
      process.env.APP_URL ||
      "http://localhost:3000",
  );
  if (
    url.username ||
    url.password ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      ))
  )
    throw Error("Invalid publishing origin");
  return url.origin;
}
export function publishingCallbackUrl() {
  return `${publishingOrigin()}/api/administration/x-publishing/callback`;
}
export function publishingCookie(value: string, age = 600) {
  return `${stateCookieName}=${value}; Path=/api/administration/x-publishing; HttpOnly; SameSite=Lax; Max-Age=${age}${publishingOrigin().startsWith("https:") ? "; Secure" : ""}`;
}
export function publishingConfiguration() {
  const missing = [
    "X_PUBLISH_CLIENT_ID",
    "X_PUBLISH_CLIENT_SECRET",
    "X_PUBLISH_ACCOUNT_USERNAME",
  ].filter((key) => !process.env[key]?.trim());
  if (
    !process.env.BETTER_AUTH_SECRET ||
    process.env.BETTER_AUTH_SECRET.length < 32
  )
    missing.push("BETTER_AUTH_SECRET");
  return {
    configured: !missing.length,
    missing,
    callbackUrl: publishingCallbackUrl(),
    expectedUsername:
      process.env.X_PUBLISH_ACCOUNT_USERNAME?.trim().replace(/^@/, "") || null,
  };
}
function encryptionKey() {
  if (
    !process.env.BETTER_AUTH_SECRET ||
    process.env.BETTER_AUTH_SECRET.length < 32
  )
    throw Error("Publishing encryption unavailable");
  return createHash("sha256")
    .update(`crowdzero:x-publishing:v1:${process.env.BETTER_AUTH_SECRET}`)
    .digest();
}
export function sealPublishingSecret(value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), encrypted]
    .map((part) => part.toString("base64url"))
    .join(".");
}
export function openPublishingSecret(value: string) {
  const [iv, tag, encrypted] = value
    .split(".")
    .map((part) => Buffer.from(part, "base64url"));
  const cipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAuthTag(tag);
  return Buffer.concat([cipher.update(encrypted), cipher.final()]).toString(
    "utf8",
  );
}
export async function exchangePublishingToken(
  form: URLSearchParams,
  request: typeof fetch = fetch,
) {
  if (!publishingConfiguration().configured)
    throw Error("Publishing OAuth is not configured");
  const response = await request("https://api.x.com/2/oauth2/token", {
    method: "POST",
    redirect: "error",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      authorization: `Basic ${Buffer.from(`${encodeURIComponent(process.env.X_PUBLISH_CLIENT_ID!)}:${encodeURIComponent(process.env.X_PUBLISH_CLIENT_SECRET!)}`).toString("base64")}`,
    },
    body: form,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error("X publishing authorization failed");
  const token = await response.json();
  const scopes = new Set(String(token.scope || "").split(" "));
  if (scopes.has("media.write")) scopes.add("media");
  if (
    typeof token.access_token !== "string" ||
    !token.access_token ||
    typeof token.refresh_token !== "string" ||
    !token.refresh_token ||
    !Number.isFinite(token.expires_in) ||
    token.expires_in <= 0 ||
    !publishingScopes.every((scope) => scopes.has(scope))
  )
    throw Error("X publishing permissions are incomplete");
  return {
    accessToken: token.access_token as string,
    refreshToken: token.refresh_token as string,
    expiresAt: new Date(Date.now() + token.expires_in * 1000),
    scopes: [...scopes],
  };
}
export async function publishingConnectionStatus(db: Db) {
  const configuration = publishingConfiguration();
  const record = await db
    .collection("platformIntegrations")
    .findOne({ id: "x-publishing" });
  return {
    ...configuration,
    connected:
      !!record &&
      !record.reconnectRequired &&
      record.username?.toLowerCase() ===
        configuration.expectedUsername?.toLowerCase(),
    username: record?.username || null,
    reconnectRequired: !!record?.reconnectRequired,
  };
}
/** Called under the existing global publication lock, serializing token rotation. */
export async function connectedXPublishingOptions(
  db: Db,
  request: typeof fetch = fetch,
): Promise<XPublisher> {
  const collection = db.collection("platformIntegrations");
  const record = await collection.findOne({ id: "x-publishing" });
  if (!record) {
    if (publishingConfiguration().expectedUsername)
      throw Error("Connect the verified platform X account before publishing");
    return xPublishingOptions();
  }
  if (
    record.reconnectRequired ||
    record.username?.toLowerCase() !==
      publishingConfiguration().expectedUsername?.toLowerCase()
  )
    throw Error("Reconnect the platform X account");
  if (new Date(record.expiresAt).getTime() > Date.now() + 60000)
    return {
      userAccessToken: openPublishingSecret(record.accessToken),
      appUrl: process.env.APP_URL || publishingOrigin(),
      fetcher: request,
    };
  // Claim before rotating: a lost/ambiguous refresh must not reuse an old refresh token.
  const claim = await collection.updateOne(
    {
      id: "x-publishing",
      version: record.version,
      reconnectRequired: { $ne: true },
    },
    { $set: { reconnectRequired: true } },
  );
  if (claim.modifiedCount !== 1)
    throw Error("Reconnect the platform X account");
  const token = await exchangePublishingToken(
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: openPublishingSecret(record.refreshToken),
    }),
    request,
  );
  const updated = await collection.updateOne(
    { id: "x-publishing", version: record.version },
    {
      $set: {
        accessToken: sealPublishingSecret(token.accessToken),
        refreshToken: sealPublishingSecret(token.refreshToken),
        expiresAt: token.expiresAt,
        scopes: token.scopes,
        version: randomBytes(16).toString("hex"),
        reconnectRequired: false,
        updatedAt: new Date(),
      },
    },
  );
  if (updated.modifiedCount !== 1)
    throw Error("X publishing connection changed");
  return {
    userAccessToken: token.accessToken,
    appUrl: process.env.APP_URL || publishingOrigin(),
    fetcher: request,
  };
}
