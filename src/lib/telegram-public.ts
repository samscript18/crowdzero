// Public channel verified against the configured bot's getChat response.
export const telegramChannelUrl = "https://t.me/crowdzeroalerts";
export const telegramCommands = [
  { command: "help", description: "Show commands and examples" },
  {
    command: "score",
    description: "Trader score — use /score @username",
  },
  { command: "consensus", description: "Market views — try /consensus BTC" },
  { command: "list", description: "Show followed topics and alert settings" },
  { command: "start", description: "Show help and resume alerts" },
  { command: "stop", description: "Pause personal alerts" },
];
export const telegramHelp = [
  "CROWDZERO commands",
  "/score @username — view a trader’s track record using their source username in CROWDZERO. Numeric trader IDs still work.",
  "/consensus <asset> — compare market views. Example: /consensus BTC.",
  "/list — view your followed topics and alert settings.",
  "/stop — pause personal alerts. /start — resume them.",
  "/help — show this guide again.",
  "Manage linked-account follows and alert preferences in your CROWDZERO workspace.",
  `Join the shared broadcast feed: ${telegramChannelUrl}`,
].join("\n\n");

export const telegramCommandKeyboard = {
  keyboard: [
    [{ text: "/score" }, { text: "/consensus" }],
    [{ text: "/help" }, { text: "/list" }],
  ],
  resize_keyboard: true,
  is_persistent: true,
  input_field_placeholder: "/score @username or /consensus BTC",
};
