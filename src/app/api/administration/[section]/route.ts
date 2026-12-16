import { createAdministrationHandler } from "@/lib/administration-handler";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const handler = createAdministrationHandler();
export const GET = handler;
export const POST = handler;
