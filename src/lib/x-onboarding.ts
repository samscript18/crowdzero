import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomBytes } from "node:crypto";
import type { Db } from "mongodb";
import { z } from "zod";
import type { AuthContext } from "@better-auth/core";
import { boundedJson } from "./request-body";

import { sendAccountEmail } from "./email";
export type XProfile = {
  id: string;
  name: string;
  image?: string;
  email?: string;
  signupTermsAccepted?: boolean;
};
export const xCallbackScope = new AsyncLocalStorage<{ identity?: XProfile }>();
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const lifetime = 10 * 60 * 1000;
const cookieName = "crowdzero_x_onboarding";
function origin() {
  return new URL(
    process.env.BETTER_AUTH_URL ||
      process.env.APP_URL ||
      "http://localhost:3000",
  );
}
function cookie(token: string, maxAge = 600) {
  return `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${origin().protocol === "https:" ? "; Secure" : ""}`;
}
export async function issueXOnboarding(db: Db, profile: XProfile) {
  if (profile.signupTermsAccepted !== true)
    throw Error("Signup acceptance is required");
  if (!/^\d+$/.test(profile.id)) throw Error("Invalid X identity");
  const token = randomBytes(32).toString("hex");
  const collection = db.collection("xOnboarding");
  await collection.createIndex({ stateHash: 1 }, { unique: true });
  await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await collection.insertOne({
    stateHash: hash(token),
    providerId: "twitter",
    accountId: profile.id,
    name: profile.name,
    image: profile.image,
    expiresAt: new Date(Date.now() + lifetime),
    attempts: 0,
    signupTermsAccepted: profile.signupTermsAccepted === true,
  });
  return new Response(null, {
    status: 303,
    headers: {
      location: new URL("/auth/x-onboarding", origin()).toString(),
      "set-cookie": cookie(token),
      "Cache-Control": "private, no-store",
    },
  });
}
export function createXOnboardingHandler(
  db: Db,
  context: AuthContext,
  email: typeof sendAccountEmail = sendAccountEmail,
) {
  return async (request: Request) => {
    const response = (message: string, status = 200) =>
      Response.json(
        { message },
        { status, headers: { "Cache-Control": "private, no-store" } },
      );
    try {
      const state = request.headers
        .get("cookie")
        ?.split(";")
        .map((v) => v.trim())
        .find((v) => v.startsWith(cookieName + "="))
        ?.slice(cookieName.length + 1);
      if (!state || !/^[a-f0-9]{64}$/.test(state))
        return response("Restart X sign-in to continue.", 400);
      const collection = db.collection("xOnboarding");
      const stateHash = hash(state);
      if (request.method === "POST") {
        if (request.headers.get("origin") !== origin().origin)
          throw Error("ORIGIN");
        const body = await boundedJson(request);
        if (
          email === sendAccountEmail &&
          (!process.env.BREVO_API_KEY || !process.env.EMAIL_FROM)
        )
          return response(
            "Email verification is not configured. Contact support.",
            503,
          );
        const address = z
          .email()
          .max(254)
          .parse(body.email)
          .trim()
          .toLowerCase();
        const pending = await collection.findOneAndUpdate(
          {
            stateHash,
            expiresAt: { $gt: new Date() },
            attempts: { $lt: 5 },
            verificationClaimed: { $ne: true },
          },
          { $inc: { attempts: 1 } },
          { returnDocument: "after" },
        );
        if (!pending) return response("Restart X sign-in to continue.", 400);
        // Identical public response for an unavailable email; never link a matching account.
        if (await context.internalAdapter.findUserByEmail(address))
          return response(
            "If this address can be used, open its verification email in this browser. If no email arrives, retry or contact support.",
          );
        const token = randomBytes(32).toString("hex");
        await collection.updateOne(
          { stateHash, verificationClaimed: { $ne: true } },
          { $set: { email: address, verificationHash: hash(token) } },
        );
        try {
          await email(
            address,
            "Verify your email for X sign-in",
            new URL(
              "/api/auth/x-onboarding?token=" + token,
              origin(),
            ).toString(),
          );
          await collection.updateOne(
            { stateHash },
            { $set: { deliveryStatus: "requested" } },
          );
        } catch {
          await collection.updateOne(
            { stateHash },
            { $set: { deliveryStatus: "failed" } },
          );
        }

        return response(
          "If this address can be used, open its verification email in this browser. If no email arrives, retry or contact support.",
        );
      }
      const token = new URL(request.url).searchParams.get("token");
      if (!token || !/^[a-f0-9]{64}$/.test(token))
        return response("Invalid verification request.", 400);
      const pending = await collection.findOneAndUpdate(
        {
          stateHash,
          verificationHash: hash(token),
          expiresAt: { $gt: new Date() },
          verificationClaimed: { $ne: true },
        },
        { $set: { verificationClaimed: true } },
        { returnDocument: "after" },
      );
      if (!pending?.email)
        return response("Restart X sign-in to continue.", 400);
      // Serialize provisioning for this immutable identity. The claim expires after an
      // interrupted request; transactional provisioning and unique indexes remain authoritative.
      const claims = db.collection("xOnboardingClaims");
      await claims.createIndex({ accountId: 1 }, { unique: true });
      await claims.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      await claims.insertOne({
        accountId: pending.accountId,
        stateHash,
        expiresAt: new Date(Date.now() + lifetime),
        createdAt: new Date(),
      });
      let userId: string | undefined;
      try {
        if (
          (await context.internalAdapter.findAccountByKey({
            providerId: "twitter",
            accountId: pending.accountId,
          })) ||
          (await context.internalAdapter.findUserByEmail(pending.email))
        )
          throw Error("CONFLICT");
        const created = await context.internalAdapter.createOAuthUser(
          {
            name: pending.name,
            email: pending.email,
            emailVerified: true,
            image: pending.image || null,
          },
          { providerId: "twitter", accountId: pending.accountId },
        );
        userId = created.user.id;
        if (pending.signupTermsAccepted === true)
          await db.collection("termsAcceptances").updateOne(
            { userId, version: "2026-12-16" },
            {
              $setOnInsert: {
                userId,
                version: "2026-12-16",
                documents: ["terms", "privacy"],
                acceptedAt: new Date(),
              },
            },
            { upsert: true },
          );
        await claims.updateOne(
          { accountId: pending.accountId },
          { $set: { userId, completedAt: new Date() } },
        );
      } catch {
        // The library's supported provisioning seam and unique email/provider indexes prevent
        // cross-provider linking. No session is issued by email verification.
        return response(
          "Unable to complete onboarding. Restart X sign-in or contact support.",
          409,
        );
      } finally {
        await collection.deleteOne({ stateHash });
        await claims.deleteOne({ accountId: pending.accountId, stateHash });
      }
      return new Response(null, {
        status: 303,
        headers: {
          location: new URL("/login?onboarding=verified", origin()).toString(),
          "set-cookie": cookie("", 0),
          "Cache-Control": "private, no-store",
        },
      });
    } catch {
      return response(
        "Unable to complete onboarding. Check configuration or restart X sign-in.",
        400,
      );
    }
  };
}
