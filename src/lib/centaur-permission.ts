import { AsyncLocalStorage } from "node:async_hooks";
import { timingSafeEqual } from "node:crypto";
export type CentaurOperation =
  "ingest" | "store" | "analyze" | "distribute" | "publish";
const localAccess = new AsyncLocalStorage<boolean>();
const dependencies: Record<CentaurOperation, CentaurOperation[]> = {
  ingest: ["ingest", "store"],
  store: ["store"],
  analyze: ["analyze"],
  distribute: ["analyze", "distribute"],
  publish: ["store", "analyze", "distribute", "publish"],
};
export class CentaurPermissionError extends Error {
  constructor(public operation: CentaurOperation) {
    super("Centaur data-use permission does not permit this operation");
    this.name = "CentaurPermissionError";
  }
}
export function centaurPermission(
  operation: CentaurOperation,
  env: Record<string, string | undefined> = process.env,
) {
  const local =
    env.NODE_ENV !== "production" && env.CENTAUR_LOCAL_TESTING === "true";
  if (
    local &&
    (["store", "analyze"].includes(operation) ||
      (operation === "distribute" && localAccess.getStore()))
  )
    return true;
  const allowed = new Set(
    (env.CENTAUR_ALLOWED_OPERATIONS || "").split(",").map((v) => v.trim()),
  );
  return (
    !!env.CENTAUR_DATA_PERMISSION_REFERENCE?.trim() &&
    dependencies[operation].every((scope) => allowed.has(scope))
  );
}
export function requireCentaurPermission(operation: CentaurOperation) {
  if (!centaurPermission(operation))
    throw new CentaurPermissionError(operation);
}
export function withCentaurRequest<T>(request: Request, work: () => T): T {
  let authenticated = false;
  const token = process.env.CENTAUR_LOCAL_TEST_TOKEN,
    provided = request.headers.get("x-crowdzero-local-test-token");
  if (
    process.env.NODE_ENV !== "production" &&
    process.env.CENTAUR_LOCAL_TESTING === "true" &&
    token &&
    token.length >= 32 &&
    provided
  ) {
    const a = Buffer.from(token),
      b = Buffer.from(provided);
    authenticated = a.length === b.length && timingSafeEqual(a, b);
  }
  return localAccess.run(authenticated, work);
}
export function withCentaurLocalTool<T>(work: () => T): T {
  return localAccess.run(
    process.env.NODE_ENV !== "production" &&
      process.env.CENTAUR_LOCAL_TESTING === "true",
    work,
  );
}
