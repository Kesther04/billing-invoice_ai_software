// server/src/config/env.ts
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV:     z.enum(["development", "test", "production"]).default("development"),
  PORT:         z.string().default("5000"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  JWT_ACCESS_SECRET:   z.string().min(28, "JWT_ACCESS_SECRET must be at least 28 characters"),
  JWT_REFRESH_SECRET:  z.string().min(28, "JWT_REFRESH_SECRET must be at least 28 characters"),

  // Groq (AI drafting)
  GROQ_API_KEY: z.string().min(1, "GROQ_API_KEY is required"),
  GROQ_MODEL:   z.string().min(1, "GROQ_MODEL is required"),

  // SMTP (password reset emails) — required so a missing/misspelled var
  // fails loudly at boot instead of silently breaking mail delivery later.
  SMTP_HOST:   z.string().min(1, "SMTP_HOST is required"),
  SMTP_PORT:   z.string().default("587"),
  SMTP_SECURE: z.string().default("false"),
  SMTP_USER:   z.string().min(1, "SMTP_USER is required"),
  SMTP_PASS:   z.string().min(1, "SMTP_PASS is required"),
  SMTP_FROM:   z.string().email("SMTP_FROM must be a valid email address"),

  FLUTTERWAVE_SECRET_KEY: z.string().min(1, "FLUTTERWAVE_SECRET_KEY is required"),
  FLUTTERWAVE_WEBHOOK_HASH: z.string().min(1, "FLUTTERWAVE_WEBHOOK_HASH is required"),
  // Optional
  FRONTEND_URL: z.string().default("https://traqbill.vercel.app").describe("The URL of the frontend application, used for CORS and reset links"),

  // More allowed browser origins, comma separated (e.g. a preview deployment)
  CORS_EXTRA_ORIGINS: z.string().default(""),
  // How many proxies sit in front of the API. Rate limits need the visitor's
  // real address: too low and everyone shares one limit, too high and
  // visitors can fake theirs. 1 suits Render, Railway, Fly and similar.
  TRUST_PROXY: z.coerce.number().int().min(0).optional(),

  // Operations (all optional)
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
  ERROR_ALERT_WEBHOOK_URL: z.string().url().optional().or(z.literal("")),
  ADMIN_API_TOKEN: z.string().min(24, "ADMIN_API_TOKEN must be at least 24 characters").optional().or(z.literal("")),

  // Queues/jobs (BullMQ)
  REDIS_URL: z.string().default("redis://localhost:6379"),
});

function loadEnv() {
  // We use process.env directly here
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error("❌  Invalid environment variables:");
    result.error.issues.forEach((e) => {
      console.error(`   ${e.path.join(".")}: ${e.message}`);
    });
    // If validation fails, the app will stop here
    process.exit(1);
  }
  return result.data;
}

export const env = loadEnv();