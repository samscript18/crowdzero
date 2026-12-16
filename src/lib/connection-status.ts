export function connectionStatus(
  env: Record<string, string | undefined> = process.env,
) {
  const present = (key: string) => !!env[key]?.trim();
  let https = false;
  try {
    const u = new URL(env.APP_URL ?? "");
    https =
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  } catch {}
  return {
    centaur: present("CENTAUR_API_KEY"),
    mongodb: present("MONGODB_URI"),
    marketData: {
      provider: present("PRICE_DATA_URL")
        ? "custom-feed"
        : present("TWELVE_DATA_API_KEY")
          ? "twelve-data"
          : "unconfigured",
      mappingConfigured: validMap(env.MARKET_SYMBOL_MAP),
    },
    telegram: {
      token: present("TELEGRAM_BOT_TOKEN"),
      webhookSecret: present("TELEGRAM_WEBHOOK_SECRET"),
      channel: present("TELEGRAM_CHANNEL_ID"),
    },
    x: {
      publishingOAuthConfigured: [
        "X_PUBLISH_CLIENT_ID",
        "X_PUBLISH_CLIENT_SECRET",
        "X_PUBLISH_ACCOUNT_USERNAME",
      ].every(present),
      userToken: present("X_USER_ACCESS_TOKEN"),
      authMode: env.X_PUBLISH_AUTH_MODE || "oauth2",
      legacyCredentials: [
        "X_PUBLISH_CONSUMER_KEY",
        "X_PUBLISH_CONSUMER_SECRET",
        "X_PUBLISH_ACCESS_TOKEN",
        "X_PUBLISH_ACCESS_TOKEN_SECRET",
      ].every(present),
      mediaToken: present("X_USER_ACCESS_TOKEN"),
    },
    webhooks: {
      publicHttpsUrl: https,
      centaurSecret: present("CENTAUR_WEBHOOK_SECRET"),
    },
    publicationEnabled: env.PUBLISH_ALERTS === "true",
  };
}
function validMap(value: string | undefined) {
  try {
    const map = JSON.parse(value ?? "{}");
    return (
      !!map &&
      typeof map === "object" &&
      !Array.isArray(map) &&
      Object.keys(map).length > 0 &&
      Object.entries(map).every(
        ([id, row]) =>
          /^[1-9]\d*$/.test(id) &&
          !!row &&
          typeof row === "object" &&
          typeof (row as { symbol?: unknown }).symbol === "string" &&
          !!(row as { symbol: string }).symbol.trim(),
      )
    );
  } catch {
    return false;
  }
}
