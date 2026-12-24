import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { expect } from "vitest";

export const stubs = (globalThis as any).__stubs as {
  outbox: any[]; failMail: boolean; aiInvoice: unknown; aiReminder: unknown;
  transactions: Map<string, any>; failVerify: boolean;
};

let base = "";
let server: Server;

export async function startApp({ jobs = false } = {}): Promise<void> {
  const app = (await import("../../src/app")).default;
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  if (jobs) await (await import("../../src/jobs")).startJobSystem();
}

export async function stopApp(): Promise<void> {
  server?.closeAllConnections();
  server?.close();
  await (await import("../../src/jobs")).stopJobSystem();
  await (await import("../../src/config/prisma")).default.$disconnect();
}

export interface Reply { status: number; body: any; headers: Headers }

export async function call(method: string, path: string, opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<Reply> {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      ...opts.headers,
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body: any = text;
  try { body = text ? JSON.parse(text) : undefined; } catch { /* plain text */ }
  return { status: res.status, body, headers: res.headers };
}

export interface Account { token: string; userId: string; orgId: string; email: string; cookie: string }

let seq = 0;
export async function register(name: string, orgName?: string): Promise<Account> {
  const email = `user${++seq}-${Date.now()}@example.com`;
  const r = await call("POST", orgName ? "/auth/register/create-org" : "/auth/register/individual", {
    body: { name, email, password: "correct horse battery", ...(orgName ? { orgName } : {}) },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return {
    token: r.body.data.accessToken, userId: r.body.data.user.id, orgId: r.body.data.organization.id, email,
    cookie: r.headers.get("set-cookie")!.split(";")[0],
  };
}

/** YYYY-MM-DD, n days from today (UTC). */
export const day = (n = 0) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

export function invoiceBody(over: Record<string, unknown> = {}) {
  return {
    from: { name: "Sender" }, to: { name: "Client Co", email: "client@example.com" }, clientId: null,
    issueDate: day(), dueDate: day(14), status: "draft",
    lineItems: [{ id: "x", description: "Work", quantity: 1, unitPrice: 100, total: 100 }],
    subtotal: 100, taxRate: 0, taxAmount: 0, discountAmount: 0, total: 100, currency: "USD", notes: "",
    ...over,
  };
}

let txId = 1000;
/** Pays a checkout link the way Flutterwave would: record it, then call our webhook. */
export async function pay(txRef: string, amount: number, currency: string, over: { id?: number; status?: string; hash?: string; claim?: Record<string, unknown> } = {}): Promise<Reply & { id: number }> {
  const id = over.id ?? ++txId;
  const data = { id, tx_ref: txRef, amount, currency, status: over.status ?? "successful" };
  stubs.transactions.set(String(id), data);
  const r = await call("POST", "/payments/webhook", {
    headers: { "verif-hash": over.hash ?? "test-webhook-hash" },
    body: { event: "charge.completed", data: { ...data, ...over.claim } },
  });
  return { ...r, id };
}

export const prisma = async () => (await import("../../src/config/prisma")).default;

/** Most recent checkout reference for an invoice. */
export async function latestPayment(invoiceId: string) {
  return (await prisma()).payment.findFirstOrThrow({ where: { invoiceId }, orderBy: { createdAt: "desc" } });
}

export async function until<T>(what: string, fn: () => Promise<T | undefined | null | false> | T | undefined | null | false, ms = 8000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v as T;
    if (Date.now() > end) throw new Error(`Timed out waiting for: ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
}
