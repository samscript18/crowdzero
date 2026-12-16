import { xCallbackScope, issueXOnboarding } from "./x-onboarding";
import { xProfile, hasPasswordAccount } from "./auth-policy";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import {
  APIError,
  createAuthMiddleware,
  addOAuthServerContext,
  getOAuthState,
} from "better-auth/api";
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
  instance = createAccountAuth(db);
  return instance;
}
export function createAccountAuth(
  db: import("mongodb").Db,
  adapter?: BetterAuthOptions["database"],
  emailTransport: typeof sendAccountEmail = sendAccountEmail,
) {
  let service: ReturnType<typeof betterAuth>;
  const available = authAvailability();
  const options: BetterAuthOptions = {
    appName: "CROWDZERO",
    baseURL: process.env.BETTER_AUTH_URL || process.env.APP_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database:
      adapter ?? mongodbAdapter(db, { client: db.client, transaction: true }),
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
          await service.$context
        ).internalAdapter.findAccounts(user.id);
        if (hasPasswordAccount(accounts))
          await emailTransport(user.email, "Reset your password", url);
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: false,
      afterEmailVerification: async (user) => {
        if (available.email)
          await emailTransport(
            user.email,
            "Welcome to CROWDZERO",
            new URL(
              "/dashboard",
              process.env.BETTER_AUTH_URL ||
                process.env.APP_URL ||
                "http://localhost:3000",
            ).toString(),
          );
      },
      sendVerificationEmail: async ({ user, url }) =>
        emailTransport(user.email, "Verify your email", url),
    },
    socialProviders: {
      ...(available.google
        ? {
            google: {
              disableImplicitSignUp: true,
              clientId: process.env.GOOGLE_CLIENT_ID!,
              clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            },
          }
        : {}),
      ...(available.twitter
        ? {
            twitter: {
              disableImplicitSignUp: true,
              clientId: process.env.X_AUTH_CLIENT_ID!,
              clientSecret: process.env.X_AUTH_CLIENT_SECRET!,
              disableDefaultScope: true,
              scope: [
                "users.read",
                "tweet.read",
                ...(process.env.X_AUTH_REQUEST_EMAIL === "true"
                  ? ["users.email"]
                  : []),
              ],
              getUserInfo: async (token: { accessToken?: string }) => {
                const profile = token.accessToken
                  ? await xProfile(token.accessToken)
                  : null;
                if (!profile) return null;
                const context = await service.$context;
                const account = await context.internalAdapter.findAccountByKey({
                  providerId: "twitter",
                  accountId: profile.id,
                });
                if (account) {
                  const user = await context.internalAdapter.findUserById(
                    account.userId,
                  );
                  if (!user) return null;
                  return {
                    user: {
                      id: profile.id,
                      name: profile.name,
                      email: user.email,
                      emailVerified: user.emailVerified,
                      image: profile.image,
                    },
                    data: {
                      data: {
                        id: profile.id,
                        name: profile.name,
                        username: "",
                      },
                    },
                  };
                }
                if (!profile.email) {
                  const scope = xCallbackScope.getStore();
                  const state = await getOAuthState();
                  if (
                    scope &&
                    state?.requestSignUp &&
                    state.serverContext?.signupTermsAccepted === true
                  )
                    scope.identity = { ...profile, signupTermsAccepted: true };
                  return null;
                }
                return {
                  user: {
                    id: profile.id,
                    name: profile.name,
                    email: profile.email,
                    emailVerified: true,
                    image: profile.image,
                  },
                  data: {
                    data: { id: profile.id, name: profile.name, username: "" },
                  },
                };
              },
            },
          }
        : {}),
    },
    hooks: {
      after: createAuthMiddleware(async (ctx) => {
        const user = ctx.context.session?.user;
        if (
          ctx.path !== "/change-password" ||
          !user ||
          ctx.context.returned instanceof APIError
        )
          return;
        const id = crypto.randomUUID();
        try {
          await db.collection("accountSecurityEvents").updateOne(
            { userId: user.id, id },
            {
              $setOnInsert: {
                userId: user.id,
                id,
                type: "password-changed",
                createdAt: new Date(),
              },
            },
            { upsert: true },
          );
          await db.collection("personal_notifications").updateOne(
            { userId: user.id, id },
            {
              $setOnInsert: {
                userId: user.id,
                id,
                title: "Your password was changed",
                kind: "security",
                readAt: null,
                createdAt: new Date(),
              },
            },
            { upsert: true },
          );
          if (available.email)
            await emailTransport(
              user.email,
              "Your password was changed",
              new URL(
                "/dashboard/settings",
                process.env.BETTER_AUTH_URL ||
                  process.env.APP_URL ||
                  "http://localhost:3000",
              ).toString(),
            );
        } catch {
          console.warn("Account security notification could not be delivered");
        }
      }),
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
        if (
          ctx.path === "/sign-in/social" &&
          ctx.body?.requestSignUp === true
        ) {
          if (ctx.body?.termsAccepted !== true)
            throw new APIError("BAD_REQUEST", {
              message: "Accept the signup terms before continuing",
            });
          await addOAuthServerContext({ signupTermsAccepted: true });
        }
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
            const state =
              ctx?.path?.startsWith("/callback/") ||
              ctx?.path === "/sign-in/social"
                ? await getOAuthState()
                : null;
            if (
              (ctx?.path === "/sign-up/email" &&
                ctx.body?.termsAccepted === true) ||
              state?.serverContext?.signupTermsAccepted === true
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
              await service.$context
            ).internalAdapter.findUserById(session.userId);
            if (
              !user?.emailVerified ||
              (user as { suspended?: boolean } | null)?.suspended
            )
              return false;
          },
        },
      },
      verification: {
        create: {
          before: async (record) => {
            if (record.identifier.startsWith("reset-password:")) {
              const accounts = await (
                await service.$context
              ).internalAdapter.findAccounts(record.value);
              if (!hasPasswordAccount(accounts)) return false;
            }
          },
        },
      },
    },
  };
  service = betterAuth(options);
  const handler = service.handler;
  return {
    ...service,
    handler: async (request: Request) =>
      xCallbackScope.run({}, async () => {
        const response = await handler(request);
        const identity = xCallbackScope.getStore()?.identity;
        if (
          identity &&
          new URL(request.url).pathname === "/api/auth/callback/twitter"
        ) {
          // The provider profile runs after Better Auth validates OAuth state.
          if (!identity.signupTermsAccepted) return response;
          const redirect = await issueXOnboarding(db, identity);
          for (const cookie of response.headers.getSetCookie())
            redirect.headers.append("set-cookie", cookie);
          return redirect;
        }
        return response;
      }),
  };
}
