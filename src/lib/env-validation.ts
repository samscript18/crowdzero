import { jobSchedule } from "../inngest/schedule";

export function environmentIssues(
  env: Record<string, string | undefined>,
  production: boolean,
) {
  const issues: string[] = [];
  try {
    jobSchedule(env);
  } catch (error) {
    issues.push(
      error instanceof Error ? error.message : "Invalid background schedule",
    );
  }
  const has = (name: string) => !!env[name]?.trim();
  const requireKeys = (names: string[]) =>
    names
      .filter((name) => !has(name))
      .forEach((name) => issues.push(`Missing ${name}`));

  if (production) {
    requireKeys([
      "MONGODB_URI",
      "CENTAUR_API_KEY",
      "ADMIN_TOKEN",
      "CRON_SECRET",
      "APP_URL",
    ]);
    try {
      const appUrl = new URL(env.APP_URL ?? "");
      if (
        appUrl.protocol !== "https:" ||
        !!appUrl.username ||
        !!appUrl.password ||
        ["localhost", "127.0.0.1", "[::1]"].includes(appUrl.hostname)
      )
        issues.push("APP_URL must be public HTTPS in production");
    } catch {
      issues.push("APP_URL must be a valid URL");
    }
  }
  if (env.PUBLISH_ALERTS === "true") {
    if (!has("MONGODB_URI")) issues.push("Publishing requires MONGODB_URI");
    if (!has("APP_URL")) issues.push("Publishing requires APP_URL");
    if (
      !has("TELEGRAM_BOT_TOKEN") &&
      !has("X_USER_ACCESS_TOKEN") &&
      !(
        has("X_PUBLISH_CLIENT_ID") &&
        has("X_PUBLISH_CLIENT_SECRET") &&
        has("X_PUBLISH_ACCOUNT_USERNAME")
      ) &&
      env.X_PUBLISH_AUTH_MODE !== "oauth1"
    )
      issues.push(
        "Publishing requires a Telegram bot, X user token or configured X publishing OAuth client",
      );
    if (has("X_USER_ACCESS_TOKEN") && !has("APP_URL"))
      issues.push("X card publishing requires APP_URL");
  }
  if (has("TELEGRAM_BOT_TOKEN")) requireKeys(["TELEGRAM_WEBHOOK_SECRET"]);
  if (has("TWELVE_DATA_API_KEY") !== has("MARKET_SYMBOL_MAP"))
    issues.push(
      "TWELVE_DATA_API_KEY and MARKET_SYMBOL_MAP must be configured together",
    );
  if (has("MARKET_SYMBOL_MAP")) {
    try {
      const map = JSON.parse(env.MARKET_SYMBOL_MAP!);
      if (
        !map ||
        typeof map !== "object" ||
        Array.isArray(map) ||
        !Object.keys(map).length
      )
        issues.push("MARKET_SYMBOL_MAP must be a non-empty asset map");
    } catch {
      issues.push("MARKET_SYMBOL_MAP must be valid JSON");
    }
  }
  for (const key of ["PRICE_DATA_URL", "THEME_DATA_URL"])
    if (has(key)) {
      try {
        if (new URL(env[key]!).protocol !== "https:")
          issues.push(`${key} must use HTTPS`);
      } catch {
        issues.push(`${key} must be a valid URL`);
      }
    }
  if (
    env.PUBLISH_ALERTS !== undefined &&
    !["true", "false"].includes(env.PUBLISH_ALERTS)
  )
    issues.push("PUBLISH_ALERTS must be true or false");
  const authEnabled = [
    "BETTER_AUTH_SECRET",
    "GOOGLE_CLIENT_ID",
    "X_AUTH_CLIENT_ID",
    "BREVO_API_KEY",
  ].some(has);
  if (authEnabled) {
    requireKeys(["MONGODB_URI", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL"]);
    if (has("BETTER_AUTH_SECRET") && env.BETTER_AUTH_SECRET!.length < 32)
      issues.push("BETTER_AUTH_SECRET must contain at least 32 characters");
    for (const pair of [
      ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
      ["X_AUTH_CLIENT_ID", "X_AUTH_CLIENT_SECRET"],
      ["BREVO_API_KEY", "EMAIL_FROM"],
    ])
      if (has(pair[0]) !== has(pair[1]))
        issues.push(pair.join(" and ") + " must be configured together");
    if (production && has("BETTER_AUTH_URL")) {
      try {
        const url = new URL(env.BETTER_AUTH_URL!);
        if (
          url.protocol !== "https:" ||
          url.origin !== new URL(env.APP_URL || "").origin
        )
          issues.push("BETTER_AUTH_URL must match the HTTPS APP_URL origin");
      } catch {
        issues.push("BETTER_AUTH_URL must be a valid URL");
      }
    }
  }
  for (const flag of [
    "PERSONAL_ALERT_DELIVERY_ENABLED",
    "PUBLICATION_APPROVAL_REQUIRED",
    "CENTAUR_SYNC_AUTHORIZED",
    "CENTAUR_LOCAL_TESTING",
    "X_AUTH_REQUEST_EMAIL",
    "BACKGROUND_JOBS_ENABLED",
    "INNGEST_DEV",
  ])
    if (env[flag] !== undefined && !["true", "false"].includes(env[flag]!))
      issues.push(`${flag} must be true or false`);
  if (env.CENTAUR_SYNC_AUTHORIZED === "true")
    requireKeys(["CENTAUR_DATA_PERMISSION_REFERENCE"]);
  if (env.PERSONAL_ALERT_DELIVERY_ENABLED === "true")
    requireKeys(["APP_URL", "MONGODB_URI", "BETTER_AUTH_SECRET"]);
  if (env.BACKGROUND_JOBS_ENABLED === "true") {
    requireKeys(["INNGEST_EVENT_KEY", "INNGEST_SIGNING_KEY", "MONGODB_URI"]);
    if (env.CENTAUR_SYNC_AUTHORIZED !== "true")
      issues.push("Background sync requires CENTAUR_SYNC_AUTHORIZED=true");
  }
  if (production && env.INNGEST_DEV === "true")
    issues.push("INNGEST_DEV must be false in production");
  const operations = (env.CENTAUR_ALLOWED_OPERATIONS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (
    operations.some(
      (s) =>
        !["ingest", "store", "analyze", "distribute", "publish"].includes(s),
    )
  )
    issues.push("CENTAUR_ALLOWED_OPERATIONS contains an unsupported scope");
  if (operations.length) requireKeys(["CENTAUR_DATA_PERMISSION_REFERENCE"]);
  if (
    env.CENTAUR_SYNC_AUTHORIZED === "true" &&
    (!operations.includes("ingest") || !operations.includes("store"))
  )
    issues.push("Authorized sync requires ingest and store permission scopes");
  if (production && env.CENTAUR_LOCAL_TESTING === "true")
    issues.push("CENTAUR_LOCAL_TESTING is forbidden in production");
  if (env.CENTAUR_LOCAL_TEST_TOKEN && env.CENTAUR_LOCAL_TEST_TOKEN.length < 32)
    issues.push("CENTAUR_LOCAL_TEST_TOKEN must contain at least 32 characters");
  if (
    env.X_PUBLISH_AUTH_MODE &&
    !["oauth1", "oauth2"].includes(env.X_PUBLISH_AUTH_MODE)
  )
    issues.push("X_PUBLISH_AUTH_MODE must be oauth1 or oauth2");
  if (has("X_PUBLISH_CLIENT_ID") || has("X_PUBLISH_CLIENT_SECRET")) {
    requireKeys([
      "X_PUBLISH_CLIENT_ID",
      "X_PUBLISH_CLIENT_SECRET",
      "X_PUBLISH_ACCOUNT_USERNAME",
      "BETTER_AUTH_SECRET",
    ]);
    if (
      env.X_PUBLISH_ACCOUNT_USERNAME &&
      !/^@?[A-Za-z0-9_]{1,15}$/.test(env.X_PUBLISH_ACCOUNT_USERNAME)
    )
      issues.push("X_PUBLISH_ACCOUNT_USERNAME must be an X username");
  }
  if (env.X_PUBLISH_AUTH_MODE === "oauth1")
    requireKeys([
      "X_PUBLISH_CONSUMER_KEY",
      "X_PUBLISH_CONSUMER_SECRET",
      "X_PUBLISH_ACCESS_TOKEN",
      "X_PUBLISH_ACCESS_TOKEN_SECRET",
    ]);
  if (
    env.PUBLISH_ALERTS === "true" ||
    env.PERSONAL_ALERT_DELIVERY_ENABLED === "true"
  ) {
    if (
      !["store", "analyze", "distribute", "publish"].every((s) =>
        operations.includes(s),
      )
    )
      issues.push(
        "Delivery requires store, analyze, distribute and publish permission scopes",
      );
  }
  return issues;
}
