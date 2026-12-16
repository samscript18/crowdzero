import { createXPublishingHandler } from "@/lib/x-publishing-handler";
export const dynamic = "force-dynamic";
const handler = createXPublishingHandler();
export const GET = handler;
export const POST = handler;
