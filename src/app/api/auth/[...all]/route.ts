import { boundedText } from "@/lib/request-body";
import { auth } from "@/lib/auth";
export const dynamic = "force-dynamic";
async function handler(request: Request) {
  try {
    const input =
      request.method === "POST"
        ? new Request(request.url, {
            method: request.method,
            headers: request.headers,
            body: await boundedText(request),
            signal: request.signal,
          })
        : request;
    const response = await (await auth()).handler(input);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch {
    return Response.json(
      { message: "Authentication is currently unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
export const GET = handler;
export const POST = handler;
