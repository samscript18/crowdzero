import { telegramCommands } from "./telegram-public";
export async function configureTelegramMenu(
  token: string,
  request: typeof fetch = fetch,
) {
  if (!token) throw Error("Telegram bot token is missing");
  for (const [method, body] of [
    [
      "setMyCommands",
      { commands: telegramCommands, scope: { type: "default" } },
    ],
    [
      "setMyCommands",
      { commands: telegramCommands, scope: { type: "all_private_chats" } },
    ],
    ["setChatMenuButton", { menu_button: { type: "commands" } }],
  ] as const) {
    const response = await request(
      `https://api.telegram.org/bot${token}/${method}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!response.ok || !(await response.json()).ok)
      throw Error("Telegram command menu registration failed");
  }
}
