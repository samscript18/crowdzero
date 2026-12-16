import { createUserHandler } from "@/lib/user-handler";
export const dynamic = "force-dynamic";
const handle = createUserHandler();
export const GET = handle;
export const POST = handle;
export const DELETE = handle;
