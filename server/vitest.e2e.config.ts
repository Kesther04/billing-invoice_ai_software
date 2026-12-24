import { defineConfig } from "vitest/config";

// End-to-end suite: real HTTP, Postgres, Redis and BullMQ. Only email, Groq
// and Flutterwave are stubbed. Needs TEST_DATABASE_URL / TEST_REDIS_URL (local only).
export default defineConfig({
  test: {
    include: ["test/e2e/**/*.e2e.test.ts"],
    environment: "node",
    globalSetup: ["test/e2e/globalSetup.ts"],
    setupFiles: ["test/e2e/setup.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    maxWorkers: 4,
  },
});
