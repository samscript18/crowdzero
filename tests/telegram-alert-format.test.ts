import test from "node:test";
import assert from "node:assert/strict";
import { formatTelegramAlert } from "../src/lib/telegram-alert-format";
test("alert formatting escapes source text, separates content and includes explicit time", () => {
  const previous = process.env.APP_URL;
  process.env.APP_URL = "https://crowdzero.example";
  try {
    const message = formatTelegramAlert({
      kind: "reputation",
      title: "Alice <b> & Bob",
      summary: "Score changed from 90 to 92.",
      href: "/dashboard/traders/19",
      at: "2026-12-16T14:30:00Z",
      detectedAt: "2026-12-16T14:31:00Z",
      sentAt: "2026-12-16T14:32:00Z",
    });
    assert.match(message.text, /Alice &lt;b&gt; &amp; Bob/);
    assert.match(message.text, /\n\nScore changed/);
    assert.match(message.text, /2:30 pm UTC/);
    assert.match(message.text, /Update time: .*2:30 pm UTC/);
    assert.match(message.text, /Detected: .*2:31 pm UTC/);
    assert.match(message.text, /Sent: .*2:32 pm UTC/);
    assert.ok(!message.text.includes("Earlier update"));
    assert.match(
      message.text,
      /<a href="https:\/\/crowdzero.example\/dashboard\/traders\/19">View trader profile<\/a>/,
    );
    assert.equal(
      message.replyMarkup?.inline_keyboard[0][0].url,
      "https://crowdzero.example/dashboard/traders/19",
    );
  } finally {
    if (previous === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previous;
  }
});
test("local links are explicit clickable anchors with a local-preview explanation", () => {
  const previous = process.env.APP_URL;
  process.env.APP_URL = "http://localhost:3000";
  try {
    const message = formatTelegramAlert({
      kind: "increase",
      title: "Added to BTC",
      summary: "Updated position.",
      href: "/dashboard/reports/event%3A1",
    });
    assert.match(
      message.text,
      /<a href="http:\/\/localhost:3000\/dashboard\/reports\/event%3A1">View full report/,
    );
    assert.match(message.text, /Local preview/);
    assert.equal(message.replyMarkup, undefined);
    const unsafe = formatTelegramAlert({
      kind: "security",
      title: "Security update",
      summary: "<script>alert(1)</script>",
      href: "https://untrusted.example",
    });
    assert.ok(!unsafe.text.includes("<a href="));
    assert.ok(!unsafe.text.includes("<script>"));
  } finally {
    if (previous === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = previous;
  }
});
