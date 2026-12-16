import { xIdentity, hasPasswordAccount } from "./auth-policy";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { database } from "./store";
import { sendAccountEmail } from "./email";

export function authAvailability() {
  return {
    email: !!(
      process.env.MONGODB_URI &&
      process.env.BETTER_AUTH_SECRET &&
      process.env.BETTER_AUTH_SECRET.length >= 32 &&
      process.env.BREVO_API_KEY &&
      process.env.EMAIL_FROM
    ),
    google: !!(
      process.env.MONGODB_URI &&
      process.env.BETTER_AUTH_SECRET &&
      process.env.BETTER_AUTH_SECRET.length >= 32 &&
      process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET
    ),
    twitter: !!(
      process.env.MONGODB_URI &&
      process.env.BETTER_AUTH_SECRET &&
      process.env.BETTER_AUTH_SECRET.length >= 32 &&
      process.env.X_AUTH_CLIENT_ID &&
      process.env.X_AUTH_CLIENT_SECRET
    ),
  };
}
let instance: ReturnType<typeof betterAuth> | undefined;
export async function auth() {
  if (instance) return instance;
  if (
    !process.env.BETTER_AUTH_SECRET ||
    process.env.BETTER_AUTH_SECRET.length < 32
  )
    throw new Error("Authentication is not configured");
  const db = await database();
  if (!db) throw new Error("Authentication requires MongoDB");
  await Promise.all([
    db.collection("user").createIndex({ email: 1 }, { unique: true }),
    db
      .collection("account")
      .createIndex({ providerId: 1, accountId: 1 }, { unique: true }),
    db.collection("session").createIndex({ token: 1 }, { unique: true }),
    db
      .collection("session")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection("verification")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection("termsAcceptances")
      .createIndex({ userId: 1, version: 1 }, { unique: true }),
  ]);
  const available = authAvailability();
  const options: BetterAuthOptions = {
    appName: "CROWDZERO",
    baseURL: process.env.BETTER_AUTH_URL || process.env.APP_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(db),
    account: {
      accountLinking: { enabled: false, disableImplicitLinking: true },
      encryptOAuthTokens: true,
    },
    user: {
      additionalFields: {
        role: { type: "string", defaultValue: "USER", input: false },
        suspended: { type: "boolean", defaultValue: false, input: false },
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 20 },
    emailAndPassword: {
      enabled: available.email,
      requireEmailVerification: true,
      minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        const accounts = await (
          await instance!.$context
        ).internalAdapter.findAccounts(user.id);
        if (hasPasswordAccount(accounts))
          await sendAccountEmail(user.email, "Reset your password", url);
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      sendVerificationEmail: async ({ user, url }) =>
        sendAccountEmail(user.email, "Verify your email", url),
    },
    socialProviders: {
      ...(available.google
        ? {
            google: {
              clientId: process.env.GOOGLE_CLIENT_ID!,
              clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            },
          }
        : {}),
      ...(available.twitter
        ? {
            twitter: {
              clientId: process.env.X_AUTH_CLIENT_ID!,
              clientSecret: process.env.X_AUTH_CLIENT_SECRET!,
              disableDefaultScope: true,
              scope: ["users.read", "tweet.read", "users.email"],
              getUserInfo: async (token: { accessToken?: string }) => {
                return token.accessToken ? xIdentity(token.accessToken) : null;
              },
            },
          }
        : {}),
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (
          [
            "/link-social",
            "/unlink-account",
            "/set-password",
            "/change-email",
          ].includes(ctx.path)
        )
          throw new APIError("FORBIDDEN", {
            message: "Account method cannot be changed",
          });
        if (ctx.path === "/sign-up/email" && ctx.body?.termsAccepted !== true)
          throw new APIError("BAD_REQUEST", {
            message: "Terms acceptance is required",
          });
        if (["/change-password", "/reset-password"].includes(ctx.path)) {
          let userId = ctx.context.session?.user.id;
          if (ctx.path === "/reset-password" && ctx.body?.token) {
            const v = await ctx.context.internalAdapter.findVerificationValue(
              `reset-password:${ctx.body.token}`,
            );
            userId = v?.value;
          }
          if (
            userId &&
            !(await ctx.context.internalAdapter.findAccounts(userId)).some(
              (a) => a.providerId === "credential",
            )
          )
            throw new APIError("FORBIDDEN", {
              message: "This action is unavailable",
            });
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          after: async (user, ctx) => {
            if (
              ctx?.path === "/sign-up/email" &&
              ctx.body?.termsAccepted === true
            )
              await db.collection("termsAcceptances").updateOne(
                { userId: user.id, version: "2026-12-16" },
                {
                  $setOnInsert: {
                    userId: user.id,
                    version: "2026-12-16",
                    documents: ["terms", "privacy"],
                    acceptedAt: new Date(),
                  },
                },
                { upsert: true },
              );
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const user = await (
              await instance!.$context
            ).internalAdapter.findUserById(session.userId);
            if ((user as { suspended?: boolean } | null)?.suspended)
              return false;
          },
        },
      },
      verification: {
        create: {
          before: async (record) => {
            if (record.identifier.startsWith("reset-password:")) {
              const accounts = await (
                await instance!.$context
              ).internalAdapter.findAccounts(record.value);
              if (!hasPasswordAccount(accounts)) return false;
            }
          },
        },
      },
    },
  };
  instance = betterAuth(options);
  return instance;
}
