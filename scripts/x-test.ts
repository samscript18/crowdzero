import { publishXAlertForOperator } from "../src/lib/integrations";
import { closeDatabase } from "../src/lib/store";
const args = process.argv.slice(2);
const alertId = args.find((x) => x.startsWith("--alert-id="))?.slice(11);
if (!args.includes("--confirm-post") || !alertId) {
  console.log(
    "Usage: npm run x:test -- --alert-id=<stored-divergence-id> --confirm-post\nThis sends one real X post with its report card; PUBLISH_ALERTS is not changed.",
  );
  process.exit(0);
}
try {
  const result = await publishXAlertForOperator(alertId, { confirmed: true });
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "X operator post failed",
  );
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
