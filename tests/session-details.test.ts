import test from "node:test";
import assert from "node:assert/strict";
import { sessionDevice, sessionLocation } from "../src/lib/session-details";
test("session device labels use recorded metadata and do not invent locations", () => {
  assert.deepEqual(
    sessionDevice(
      "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36 Edg/130.0",
    ),
    { name: "Edge on Windows", type: "computer" },
  );
  assert.equal(
    sessionDevice(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile Safari/604.1",
    ).type,
    "phone",
  );
  assert.equal(sessionDevice(null).name, "Device details unavailable");
  assert.equal(sessionLocation(undefined), null);
  assert.equal(
    sessionLocation({ city: "Lagos", country: "Nigeria" }),
    "Lagos, Nigeria",
  );
});
