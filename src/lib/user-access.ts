import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { auth } from "./auth";
import { database } from "./store";
export async function userAccess(allowPending = false) {
  const requestHeaders = await headers();
  if (!getSessionCookie(new Headers(requestHeaders)))
    throw Error("UNAUTHORIZED");
  const service = await auth();
  const session = await service.api.getSession({ headers: requestHeaders });
  if (!session) throw new Error("UNAUTHORIZED");
  const context = await service.$context;
  const user = await context.internalAdapter.findUserById(session.user.id);
  if (
    !user ||
    !user.emailVerified ||
    (user as { suspended?: boolean }).suspended
  )
    throw new Error("UNAUTHORIZED");
  const db = await database();
  if (!db) throw new Error("UNAVAILABLE");
  if (
    !allowPending &&
    !(await db
      .collection("termsAcceptances")
      .findOne({ userId: user.id, version: "2026-12-16" }))
  )
    throw new Error("TERMS_REQUIRED");
  return { user, session, db, service };
}
export async function adminAccess() {
  const access = await userAccess();
  if ((access.user as { role?: string }).role !== "ADMIN")
    throw new Error("FORBIDDEN");
  return access;
}
export function sameOrigin(request: Request) {
  const expected = new URL(
    process.env.BETTER_AUTH_URL ||
      process.env.APP_URL ||
      "http://localhost:3000",
  ).origin;
  if (request.headers.get("origin") !== expected) throw new Error("FORBIDDEN");
}
