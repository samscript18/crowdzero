import {
  redeemTelegramLink,
  setLinkedTelegramEnabled,
} from "@/lib/telegram-link";
import {
  subscription,
  saveSubscription,
  telegram,
  runTool,
  parseTelegramCommand,
} from "@/lib/integrations";
import { claimTelegramUpdate, finishTelegramUpdate } from "@/lib/store";
import { verifyTelegramSecret } from "@/lib/security";
export async function POST(r: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (
    !verifyTelegramSecret(
      r.headers.get("x-telegram-bot-api-secret-token") ?? "",
      secret ?? "",
    )
  )
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  let updateId: number | undefined;
  try {
    const body = await r.json();
    if (
      typeof body.update_id !== "number" ||
      !Number.isSafeInteger(body.update_id) ||
      body.update_id < 0
    )
      return Response.json({ error: "Invalid update ID" }, { status: 400 });
    const claimedId: number = body.update_id;
    updateId = claimedId;
    if (!(await claimTelegramUpdate(claimedId)))
      return Response.json({ ok: true, duplicate: true });
    const m = body.message;
    if (!m?.chat?.id || typeof m.text !== "string") {
      await finishTelegramUpdate(claimedId, "processed");
      return Response.json({ ok: true });
    }
    const chatId = String(m.chat.id),
      { command, words } = parseTelegramCommand(m.text),
      s = (await subscription(chatId)) ?? {
        chatId,
        accountLinked: false,
        traderIds: [],
        assetIds: [],
        themes: [],
        active: true,
        token: crypto.randomUUID(),
      };
    let reply =
      "Commands: /start, /follow trader 123, /follow asset 1, /follow theme AI & semiconductors, /unfollow trader 123, /list, /consensus BTC, /score 123, /stop";
    if (command === "/start" && words[0]?.startsWith("link_")) {
      const linked =
        m.chat.type === "private" &&
        (await redeemTelegramLink(words[0].slice(5), chatId));
      reply = linked
        ? "Your CROWDZERO account is connected."
        : "This linking request is invalid, expired or already used.";
    } else if (command === "/start") {
      await setLinkedTelegramEnabled(chatId, true);
      s.active = true;
      await saveSubscription(s);
    } else if (command === "/stop") {
      await setLinkedTelegramEnabled(chatId, false);
      s.active = false;
      await saveSubscription(s);
      reply = "Personal alerts paused.";
    } else if (command === "/list") {
      reply = JSON.stringify({
        active: s.active,
        traders: s.traderIds,
        assets: s.assetIds,
        themes: s.themes,
      });
    } else if (
      s.accountLinked &&
      (command === "/follow" || command === "/unfollow")
    ) {
      reply =
        "Manage your linked account follows and alert preferences in the CROWDZERO workspace.";
    } else if (command === "/follow" || command === "/unfollow") {
      const [type, ...rest] = words,
        value = rest.join(" "),
        remove = command === "/unfollow";
      if (type === "theme" && value)
        s.themes = remove
          ? s.themes.filter((t) => t !== value)
          : [...new Set([...s.themes, value])];
      else if (
        (type === "trader" || type === "asset") &&
        Number.isInteger(Number(value)) &&
        Number(value) > 0
      ) {
        const key = type === "trader" ? "traderIds" : "assetIds";
        s[key] = remove
          ? s[key].filter((id) => id !== Number(value))
          : [...new Set([...s[key], Number(value)])];
      } else {
        await telegram(
          chatId,
          "Use /follow trader 123, /follow asset 1 or /follow theme Theme name",
        );
        return Response.json({ ok: true });
      }
      await saveSubscription(s);
      reply = "Your alert preferences have been saved.";
    } else if (command === "/consensus") {
      reply = JSON.stringify(
        await runTool("get_consensus", { asset: words[0] }),
      ).slice(0, 3900);
    } else if (command === "/score") {
      const result = (await runTool("get_trader_score", {
        traderId: Number(words[0]),
      })) as Record<string, unknown>;
      reply = JSON.stringify({
        ...result,
        history: undefined,
        coverage: undefined,
      }).slice(0, 3900);
    }
    await telegram(chatId, reply);
    await finishTelegramUpdate(claimedId, "processed");
    return Response.json({ ok: true });
  } catch {
    if (updateId !== undefined)
      await finishTelegramUpdate(updateId, "failed").catch(() => {});
    return Response.json({ error: "Bot request failed" }, { status: 503 });
  }
}
