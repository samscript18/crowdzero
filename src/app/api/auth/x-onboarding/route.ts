import { auth } from "@/lib/auth";
import { database } from "@/lib/store";
import { createXOnboardingHandler } from "@/lib/x-onboarding";
export const dynamic = "force-dynamic";
async function handle(request: Request) {
  if (
    !/(?:^|;\s*)crowdzero_x_onboarding=[a-f0-9]{64}(?:;|$)/.test(
      request.headers.get("cookie") || "",
    )
  )
    return Response.json(
      { message: "Restart X sign-in to continue." },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );

  try {
    const db = await database();
    if (!db) throw Error();
    return createXOnboardingHandler(db, await (await auth()).$context)(request);
  } catch {
    return Response.json(
      { message: "Onboarding is currently unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
export const GET = handle;
export const POST = handle;
