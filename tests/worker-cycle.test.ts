import test from "node:test";
import assert from "node:assert/strict";
import { runWorkerCycle } from "../src/lib/worker-cycle";
test("delivery runs without an hourly sync and after a failed sync", async () => {
  for (const failedSync of [false, true]) {
    const jobs: string[] = [],
      errors: string[] = [];
    await runWorkerCycle({
      ...(failedSync
        ? {
            sync: async () => {
              jobs.push("sync");
              throw Error("Provider unavailable");
            },
          }
        : {}),
      personal: async () => {
        jobs.push("personal");
      },
      publish: async () => {
        jobs.push("publish");
      },
      reportError: (job) => errors.push(job),
    });
    assert.deepEqual(
      jobs,
      failedSync ? ["sync", "personal", "publish"] : ["personal", "publish"],
    );
    assert.deepEqual(errors, failedSync ? ["sync"] : []);
  }
});
test("a personal delivery failure does not prevent platform publishing", async () => {
  let published = false;
  const errors: string[] = [];
  await runWorkerCycle({
    personal: async () => {
      throw Error("Delivery unavailable");
    },
    publish: async () => {
      published = true;
    },
    reportError: (job) => errors.push(job),
  });
  assert.equal(published, true);
  assert.deepEqual(errors, ["personal-delivery"]);
});
