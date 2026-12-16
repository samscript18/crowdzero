import { environmentIssues } from "../src/lib/env-validation";
const production = process.argv.includes("--production");
const issues = environmentIssues(process.env, production);
console.log(
  JSON.stringify(
    {
      mode: production ? "production" : "local",
      valid: issues.length === 0,
      issues,
    },
    null,
    2,
  ),
);
if (issues.length) process.exitCode = 1;
