import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // Placeholders so modules that check their settings on import can be
    // unit tested on a machine (or CI) without a .env file.
    env: {
      NODE_ENV: "test", LOG_LEVEL: "silent", DATABASE_URL: "postgresql://unused.invalid/unused",
      JWT_ACCESS_SECRET: "unit-test-access-secret-placeholder", JWT_REFRESH_SECRET: "unit-test-refresh-secret-placeholder",
      GROQ_API_KEY: "unused", GROQ_MODEL: "unused", FLUTTERWAVE_SECRET_KEY: "unused", FLUTTERWAVE_WEBHOOK_HASH: "unused",
      SMTP_HOST: "unused.invalid", SMTP_USER: "unused", SMTP_PASS: "unused", SMTP_FROM: "unused@example.com",
    },
  },
});