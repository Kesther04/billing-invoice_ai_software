// Runs before each test file: private database + Redis index, test env vars,
// and stubs for the three outside services.
import { randomBytes } from "node:crypto";
import { Client } from "pg";
import Redis from "ioredis";
import { afterAll, vi } from "vitest";
import { REDIS_BASE_URL, TEMPLATE_DB_URL, withDatabase } from "./target";

const dbName = `traqbill_e2e_${randomBytes(6).toString("hex")}`;
const templateName = new URL(TEMPLATE_DB_URL).pathname.slice(1);

async function admin(sql: string): Promise<void> {
  const client = new Client({ connectionString: withDatabase(TEMPLATE_DB_URL, "postgres") });
  await client.connect();
  try { await client.query(sql); } finally { await client.end(); }
}

// Parallel files clone the same template; retry if two clones overlap.
for (let attempt = 0; ; attempt++) {
  try { await admin(`CREATE DATABASE "${dbName}" TEMPLATE "${templateName}"`); break; }
  catch (err) {
    if (attempt >= 20) throw err;
    await new Promise((r) => setTimeout(r, 100));
  }
}

// Index 0 is left alone: it's where a dev server keeps its queues.
const redisUrl = `${REDIS_BASE_URL}/${1 + (Number(process.env.VITEST_POOL_ID ?? 1) % 15)}`;
const redis = new Redis(redisUrl);
await redis.flushdb();
await redis.quit();

Object.assign(process.env, {
  NODE_ENV: "test",
  LOG_LEVEL: process.env.LOG_LEVEL ?? "silent",
  DATABASE_URL: withDatabase(TEMPLATE_DB_URL, dbName),
  REDIS_URL: redisUrl,
  JWT_ACCESS_SECRET: "test-access-secret-test-access-secret",
  JWT_REFRESH_SECRET: "test-refresh-secret-test-refresh-secret",
  GROQ_API_KEY: "test", GROQ_MODEL: "test",
  SMTP_HOST: "smtp.invalid", SMTP_USER: "test", SMTP_PASS: "test", SMTP_FROM: "billing@example.com",
  FLUTTERWAVE_SECRET_KEY: "test", FLUTTERWAVE_WEBHOOK_HASH: "test-webhook-hash",
  FRONTEND_URL: "http://localhost:5173",
  ADMIN_API_TOKEN: "test-admin-token-test-admin-token",
});

// ── Email ───────────────────────────────────────────────────────────────────
const stubs = {
  outbox: [] as any[],
  failMail: false,
  aiInvoice: null as unknown,
  aiReminder: null as unknown,
  /** Flutterwave's own record of each transaction, keyed by id. */
  transactions: new Map<string, any>(),
  failVerify: false,
};
(globalThis as any).__stubs = stubs;

vi.mock("nodemailer", () => {
  const createTransport = () => ({
    verify: async () => true,
    sendMail: async (mail: any) => {
      const s = (globalThis as any).__stubs;
      if (s.failMail) throw new Error("SMTP down");
      s.outbox.push(mail);
      return { messageId: "test" };
    },
  });
  return { default: { createTransport }, createTransport };
});

// ── Groq ────────────────────────────────────────────────────────────────────
vi.mock("groq-sdk", () => ({
  default: class {
    chat = {
      completions: {
        create: async ({ messages }: any) => {
          const s = (globalThis as any).__stubs;
          const system = String(messages[0].content);
          const reply = system.includes("invoice parser") ? s.aiInvoice
            : system.includes("payment reminder") ? s.aiReminder : null;
          return { choices: [{ message: { content: reply ? JSON.stringify(reply) : null } }] };
        },
      },
    };
  },
}));

// ── Flutterwave ─────────────────────────────────────────────────────────────
const realFetch = globalThis.fetch;
let linkSeq = 0;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = String(input?.url ?? input);
  if (!url.startsWith("https://")) return realFetch(input, init);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  if (url === "https://api.flutterwave.com/v3/payments") {
    return json({ status: "success", message: "ok", data: { link: `https://checkout.flutterwave.com/pay/${++linkSeq}` } });
  }
  const verify = url.match(/\/transactions\/(\d+)\/verify$/);
  if (verify) {
    const tx = stubs.transactions.get(verify[1]);
    return stubs.failVerify || !tx ? json({ status: "error", message: "unavailable" }, 500) : json({ status: "success", data: tx });
  }
  throw new Error(`Unexpected outside request in a test: ${url}`);
}) as typeof fetch;

afterAll(async () => {
  await admin(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
});
