// Where the e2e suite is allowed to run. It creates and drops databases and
// flushes Redis, so anything that isn't this machine is refused outright.
function localOnly(name: string, value: string): string {
  const host = new URL(value).hostname;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
    throw new Error(`${name} must point at this machine for e2e tests, got "${host}"`);
  }
  return value;
}

export const TEMPLATE_DB_URL = localOnly(
  "TEST_DATABASE_URL",
  process.env.TEST_DATABASE_URL ?? "postgresql://test@127.0.0.1:55432/traqbill_test"
);
export const REDIS_BASE_URL = localOnly("TEST_REDIS_URL", process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6390");

export function withDatabase(url: string, database: string): string {
  const u = new URL(url);
  u.pathname = `/${database}`;
  return u.toString();
}
