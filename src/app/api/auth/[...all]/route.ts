import { auth } from "@/lib/auth";
export const dynamic = "force-dynamic";
async function handler(request: Request) {
  try {
    return await (await auth()).handler(request);
  } catch {
    return Response.json(
      { message: "Authentication is currently unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
export const GET = handler;
export const POST = handler;
