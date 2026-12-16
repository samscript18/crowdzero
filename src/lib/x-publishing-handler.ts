import { randomBytes, createHash } from "node:crypto";
import { adminAccess, sameOrigin } from "./user-access";
import {
  publishingConfiguration,
  publishingConnectionStatus,
  publishingScopes,
  publishingOrigin,
  publishingCookie,
  stateCookieName,
  hashPublishingState,
  sealPublishingSecret,
  openPublishingSecret,
  exchangePublishingToken,
} from "./x-publishing-connection";
export function createXPublishingHandler(
  access: typeof adminAccess = adminAccess,
  requestX: typeof fetch = fetch,
) {
  return async function handler(request: Request) {
    const callback = new URL(request.url).pathname.endsWith("/callback");
    const headers = { "Cache-Control": "private, no-store" };
    try {
      const { user, session, db } = await access();
      if (!callback && request.method === "GET")
        return Response.json(await publishingConnectionStatus(db), { headers });
      const config = publishingConfiguration();
      if (!config.configured)
        return Response.json(
          {
            error:
              "Configure the dedicated X publishing Client ID and Client Secret before connecting.",
            missing: config.missing,
          },
          { status: 503, headers },
        );
      if (!callback && request.method === "POST") {
        sameOrigin(request);
        const state = randomBytes(32).toString("base64url"),
          binding = randomBytes(32).toString("base64url"),
          verifier = randomBytes(32).toString("base64url");
        const records = db.collection("xPublishingOAuthStates");
        await records.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
        await records.createIndex({ stateHash: 1 }, { unique: true });
        await records.insertOne({
          stateHash: hashPublishingState(state),
          bindingHash: hashPublishingState(binding),
          actorId: user.id,
          sessionId: session.session.id,
          verifier: sealPublishingSecret(verifier),
          expiresAt: new Date(Date.now() + 600000),
        });
        const url = new URL("https://x.com/i/oauth2/authorize");
        url.search = new URLSearchParams({
          response_type: "code",
          client_id: process.env.X_PUBLISH_CLIENT_ID!,
          redirect_uri: config.callbackUrl,
          scope: publishingScopes.join(" "),
          state,
          code_challenge: createHash("sha256")
            .update(verifier)
            .digest("base64url"),
          code_challenge_method: "S256",
        }).toString();
        return Response.json(
          { url: url.toString() },
          { headers: { ...headers, "Set-Cookie": publishingCookie(binding) } },
        );
      }
      if (!callback || request.method !== "GET")
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers },
        );
      const query = new URL(request.url).searchParams;
      const state = query.get("state"),
        code = query.get("code");
      const binding = request.headers
        .get("cookie")
        ?.split(";")
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${stateCookieName}=`))
        ?.slice(stateCookieName.length + 1);
      if (
        !state ||
        state.length > 200 ||
        !binding ||
        binding.length > 200 ||
        !code ||
        code.length > 2048 ||
        query.has("error")
      )
        throw Error("Invalid authorization response");
      const record = await db
        .collection("xPublishingOAuthStates")
        .findOneAndDelete({
          stateHash: hashPublishingState(state),
          bindingHash: hashPublishingState(binding),
          actorId: user.id,
          sessionId: session.session.id,
          expiresAt: { $gt: new Date() },
        });
      if (!record) throw Error("Expired or invalid publishing authorization");
      const token = await exchangePublishingToken(
        new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: config.callbackUrl,
          code_verifier: openPublishingSecret(record.verifier),
        }),
        requestX,
      );
      const identity = await requestX("https://api.x.com/2/users/me", {
        headers: { authorization: `Bearer ${token.accessToken}` },
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
      if (!identity.ok) throw Error("X identity verification failed");
      const profile = (await identity.json()).data;
      if (
        typeof profile?.id !== "string" ||
        !/^\d+$/.test(profile.id) ||
        typeof profile.username !== "string" ||
        profile.username.toLowerCase() !==
          config.expectedUsername!.toLowerCase()
      )
        return new Response(null, {
          status: 303,
          headers: {
            ...headers,
            Location: `${publishingOrigin()}/admin/publications?x=wrong-account`,
            "Set-Cookie": publishingCookie("", 0),
          },
        });
      await db
        .collection("platformIntegrations")
        .createIndex({ id: 1 }, { unique: true });
      await db.collection("platformIntegrations").updateOne(
        { id: "x-publishing" },
        {
          $set: {
            accountId: profile.id,
            username: profile.username,
            accessToken: sealPublishingSecret(token.accessToken),
            refreshToken: sealPublishingSecret(token.refreshToken),
            expiresAt: token.expiresAt,
            scopes: token.scopes,
            version: randomBytes(16).toString("hex"),
            reconnectRequired: false,
            connectedBy: user.id,
            updatedAt: new Date(),
          },
        },
        { upsert: true },
      );
      await db.collection("adminAuditLogs").insertOne({
        actorId: user.id,
        action: "connect-x-publishing",
        accountId: profile.id,
        username: profile.username,
        createdAt: new Date(),
      });
      return new Response(null, {
        status: 303,
        headers: {
          ...headers,
          Location: `${publishingOrigin()}/admin/publications?x=connected`,
          "Set-Cookie": publishingCookie("", 0),
        },
      });
    } catch {
      if (callback)
        return new Response(null, {
          status: 303,
          headers: {
            ...headers,
            Location: `${publishingOrigin()}/admin/publications?x=failed`,
            "Set-Cookie": publishingCookie("", 0),
          },
        });
      return Response.json(
        {
          error:
            "Administrator access and valid publishing configuration are required.",
        },
        { status: 403, headers },
      );
    }
  };
}
