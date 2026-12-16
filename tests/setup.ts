Object.assign(process.env, { NODE_ENV: "test" });
process.env.CENTAUR_LOCAL_TESTING = "true";
process.env.CENTAUR_DATA_PERMISSION_REFERENCE = "isolated-test-fixtures-only";
process.env.CENTAUR_ALLOWED_OPERATIONS = "store,analyze,distribute,publish";
// Unit tests must inject transports; never make a real provider request.
globalThis.fetch = async () => {
  throw new Error(
    "Live network requests are disabled in unit tests; inject a transport",
  );
};
