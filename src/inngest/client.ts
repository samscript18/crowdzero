import { Inngest } from "inngest";
export const inngest = new Inngest({
  id: "crowdzero",
  isDev: process.env.INNGEST_DEV === "true",
  checkpointing: { maxRuntime: "180s" },
});
export function backgroundJobsEnabled() {
  return (
    process.env.BACKGROUND_JOBS_ENABLED === "true" &&
    (process.env.NODE_ENV !== "production" ||
      process.env.VERCEL_ENV === "production")
  );
}
