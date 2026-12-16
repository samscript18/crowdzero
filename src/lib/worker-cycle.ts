type SyncResult = { syncedAt: unknown };
export async function runWorkerCycle({
  sync,
  personal,
  publish,
  reportError,
}: {
  sync?: () => Promise<SyncResult>;
  personal: () => Promise<unknown>;
  publish: () => Promise<unknown>;
  reportError: (job: string, error: unknown) => void;
}) {
  // Delivery must keep running when sync fails or no new sync is due.
  let syncedAt: unknown;
  if (sync) {
    try {
      syncedAt = (await sync()).syncedAt;
    } catch (error) {
      reportError("sync", error);
    }
  }
  for (const [job, work] of [
    ["personal-delivery", personal],
    ["public-delivery", publish],
  ] as const) {
    try {
      await work();
    } catch (error) {
      reportError(job, error);
    }
  }
  return { syncedAt };
}
