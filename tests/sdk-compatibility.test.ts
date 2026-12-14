import { test } from "node:test";
import assert from "node:assert/strict";
import type { Plugin } from "@elizaos/core";
import {
  ExecutableGameFunctionStatus,
  GameWorker,
} from "@virtuals-protocol/game";
import { createCrowdZeroPlugin } from "../integrations/elizaos";
import { createVirtualsSdkTools } from "../integrations/virtuals/sdk";
const fetcher: typeof fetch = async () =>
  Response.json({
    data: { sampleSize: 10 },
    meta: { asOf: "2026-12-13T00:00:00Z" },
  });
// This assignment is an intentional compile-time check against the installed runtime.
const plugin: Plugin = createCrowdZeroPlugin({
  baseUrl: "https://crowdzero.example",
  fetcher,
});
test("plugin conforms to the installed elizaOS 2.0.5 contract", () => {
  assert.equal(plugin.actions?.length, 4);
  assert.equal(plugin.name, "crowdzero");
});
test("real GAME SDK constructs a worker and executes all four tools without network platform calls", async () => {
  const functions = createVirtualsSdkTools(
    "https://crowdzero.example",
    fetcher,
  );
  const worker = new GameWorker({
    id: "crowdzero",
    name: "CROWDZERO evidence",
    description: "Read-only evidence checks",
    functions,
  });
  assert.equal(worker.functions.length, 4);
  const args: Record<string, { value: string }>[] = [
    { asset: { value: "BTC" } },
    { traderId: { value: "123" } },
    { traderIds: { value: "123,456" } },
    { window: { value: "7D" } },
  ];
  for (let i = 0; i < functions.length; i++) {
    const result = await functions[i].execute(args[i], () => {});
    assert.equal(result.status, ExecutableGameFunctionStatus.Done);
    assert.equal(result.toJSON("test").action_status, "done");
  }
  const failed = createVirtualsSdkTools(
    "https://crowdzero.example",
    async () => new Response("", { status: 503 }),
  );
  assert.equal(
    (await failed[0].execute({ asset: { value: "BTC" } }, () => {})).status,
    ExecutableGameFunctionStatus.Failed,
  );
});
