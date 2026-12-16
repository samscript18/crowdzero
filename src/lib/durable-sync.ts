import { AsyncLocalStorage } from "node:async_hooks";

export type SyncRuntime = {
  now: string;
  full: boolean;
  baseMetadata: Record<string, unknown>;
  data: <T>(key: string, work: () => Promise<T>) => Promise<T>;
  effect: (key: string, work: () => Promise<void>) => Promise<void>;
};
const storage = new AsyncLocalStorage<SyncRuntime>();
export function withDurableSync<T>(
  runtime: SyncRuntime,
  work: () => Promise<T>,
) {
  return storage.run(runtime, work);
}
export function durableSync() {
  return storage.getStore();
}
export function syncNow() {
  return storage.getStore()?.now || new Date().toISOString();
}
export function syncDataStep<T>(
  key: string,
  work: () => Promise<T>,
): Promise<T> {
  return storage.getStore()?.data(key, work) || work();
}
export async function syncEffect(key: string, work: () => Promise<void>) {
  const runtime = storage.getStore();
  if (runtime) await runtime.effect(key, work);
  else await work();
}
