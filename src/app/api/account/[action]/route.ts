import { createAccountHandler } from "@/lib/account-handler";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
const handler = createAccountHandler();
export const GET = handler;
export const POST = handler;
