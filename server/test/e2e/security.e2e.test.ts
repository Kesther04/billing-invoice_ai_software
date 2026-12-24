import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Account, call, day, invoiceBody, latestPayment, pay, prisma, register, startApp, stopApp, stubs, until } from "./helpers";

let a: Account, b: Account;
beforeAll(async () => { await startApp(); a = await register("Tenant A", "Org A"); b = await register("Tenant B"); });
afterAll(stopApp);

const make = async (acc: Account, over = {}) => (await call("POST", "/billing/invoices", { token: acc.token, body: invoiceBody(over) })).body;
const sent = async (acc: Account, over = {}) => {
  const inv = await make(acc, over);
  const r = await call("POST", `/billing/invoices/${inv.id}/send`, { token: acc.token });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body;
};

describe("tenant isolation", () => {
  it("another tenant can't read, change, send, delete or bill against my records", async () => {
    const inv = await sent(a);
    const rec = (await call("POST", "/billing/recurring-invoices", { token: a.token, body: {
      frequency: "monthly", startDate: day(3), template: { from: {}, to: { name: "C" }, lineItems: [{ description: "x", quantity: 1, unitPrice: 1 }] } } })).body;
    const tpl = (await call("GET", "/automation/settings", { token: a.token })).body.templates[0];
    const attempts: [string, string, unknown?][] = [
      ["GET", `/billing/invoices/${inv.id}`], ["PATCH", `/billing/invoices/${inv.id}`, { notes: "hacked" }],
      ["POST", `/billing/invoices/${inv.id}/send`], ["DELETE", `/billing/invoices/${inv.id}`],
      ["POST", "/payment-links", { invoiceId: inv.id }],
      ["GET", `/clients/${inv.clientId}`], ["PATCH", `/clients/${inv.clientId}`, { name: "hacked" }], ["DELETE", `/clients/${inv.clientId}`],
      ["GET", `/billing/recurring-invoices/${rec.id}`], ["PATCH", `/billing/recurring-invoices/${rec.id}`, { interval: 2 }],
      ["POST", `/billing/recurring-invoices/${rec.id}/pause`], ["POST", `/billing/recurring-invoices/${rec.id}/cancel`], ["DELETE", `/billing/recurring-invoices/${rec.id}`],
      ["POST", `/automation/templates/${tpl.id}`, { name: "hacked", body: "x" }],
      ["GET", `/revenue/risk/clients/${inv.clientId}`],
    ];
    for (const [m, p, body] of attempts) expect((await call(m, p, { token: b.token, body })).status, `${m} ${p}`).toBe(404);
    // Pointing my own invoice at someone else's client copies nothing across.
    expect((await call("POST", "/billing/invoices", { token: b.token, body: invoiceBody({ clientId: inv.clientId }) })).status).toBe(400);
    expect((await call("PATCH", "/automation/settings", { token: b.token, body: { rules: [{ id: "on-due", templateId: tpl.id }] } })).status).toBe(400);
    for (const p of ["/billing/invoices", "/payment-links", "/billing/recurring-invoices", "/automation/reminders/log", "/billing/ai/history"]) {
      expect((await call("GET", p, { token: b.token })).body, p).toEqual([]);
    }
    expect((await call("GET", "/clients", { token: b.token })).body.data.total).toBe(0);
  });

  it("run-now only generates the caller's own schedules", async () => {
    const other = await register("Schedule owner");
    const db = await prisma();
    const rec = (await call("POST", "/billing/recurring-invoices", { token: other.token, body: {
      frequency: "monthly", startDate: day(-2), template: { from: {}, to: { name: "C" }, lineItems: [{ description: "x", quantity: 1, unitPrice: 1 }] } } })).body;
    await db.recurringInvoice.update({ where: { id: rec.id }, data: { nextRunDate: new Date(Date.now() - 1000) } });
    expect((await call("POST", "/billing/recurring-invoices/run-now", { token: b.token })).body.generated).toBe(0);
    expect((await call("POST", "/billing/recurring-invoices/run-now", { token: other.token })).body.generated).toBe(1);
  });

  it("queue health, which spans every tenant, needs the operator token", async () => {
    expect((await call("GET", "/admin/jobs", { token: a.token })).status).toBe(404);
    expect((await call("GET", "/admin/jobs", { headers: { "x-admin-token": "wrong" } })).status).toBe(404);
    expect((await call("GET", "/admin/jobs", { headers: { "x-admin-token": "test-admin-token-test-admin-token" } })).status).toBe(200);
  });

  it("two tenants can use the same invoice number; one tenant can't reuse its own", async () => {
    expect((await make(a, { invoiceNumber: "INV-001" })).invoiceNumber).toBe("INV-001");
    expect((await make(b, { invoiceNumber: "INV-001" })).invoiceNumber).toBe("INV-001");
    const dup = await call("POST", "/billing/invoices", { token: b.token, body: invoiceBody({ invoiceNumber: "INV-001" }) });
    expect(dup.status).toBe(400);
    expect(dup.body.message).toMatch(/already used/);
  });

  it("rejects missing and forged tokens", async () => {
    expect((await call("GET", "/billing/invoices")).status).toBe(401);
    expect((await call("GET", "/billing/invoices", { token: "x.y.z" })).status).toBe(401);
  });

  it("the public page exposes the invoice but not internal ids", async () => {
    const inv = await sent(b);
    const pub = (await call("GET", `/billing/invoices/public/${inv.publicToken}`)).body;
    expect(pub.invoiceNumber).toBe(inv.invoiceNumber);
    for (const k of ["id", "clientId", "recurringInvoiceId", "source"]) expect(pub).not.toHaveProperty(k);
  });
});

describe("webhook verification", () => {
  it("rejects a wrong or missing signature", async () => {
    const p = await latestPayment((await sent(a)).id);
    expect((await pay(p.txRef, 100, "USD", { hash: "nope" })).status).toBe(401);
    expect((await call("POST", "/payments/webhook", { body: {} })).status).toBe(401);
  });

  it("ignores a success claim Flutterwave itself doesn't confirm", async () => {
    const inv = await sent(a);
    const p = await latestPayment(inv.id);
    await pay(p.txRef, 100, "USD", { status: "failed", claim: { status: "successful" } });
    await pay(p.txRef, 1, "USD", { claim: { amount: 100 } });          // underpaid
    await pay(p.txRef, 100, "NGN", { claim: { currency: "USD" } });    // wrong currency
    await pay("some-other-ref", 100, "USD", { claim: { tx_ref: p.txRef } }); // someone else's payment
    expect((await call("GET", `/billing/invoices/${inv.id}`, { token: a.token })).body.amountPaid).toBe(0);
  });

  it("counts a repeated delivery once, even when deliveries race", async () => {
    const inv = await sent(a);
    const p = await latestPayment(inv.id);
    await Promise.all([1, 2, 3, 4].map(() => pay(p.txRef, 100, "USD", { id: 777 })));
    expect((await call("GET", `/billing/invoices/${inv.id}`, { token: a.token })).body).toMatchObject({ amountPaid: 100, status: "paid" });
  });

  it("applies a payment that was first reported as pending", async () => {
    const inv = await sent(a);
    const p = await latestPayment(inv.id);
    await pay(p.txRef, 100, "USD", { id: 888, status: "pending" });
    await pay(p.txRef, 100, "USD", { id: 888 });
    expect((await call("GET", `/billing/invoices/${inv.id}`, { token: a.token })).body.status).toBe("paid");
    // A later failed attempt on the same link doesn't undo it.
    await pay(p.txRef, 100, "USD", { status: "failed" });
    expect((await latestPayment(inv.id)).status).toBe("paid");
  });

  it("asks Flutterwave to retry when verification is down, then succeeds", async () => {
    const inv = await sent(a);
    const p = await latestPayment(inv.id);
    stubs.failVerify = true;
    const first = await pay(p.txRef, 100, "USD", { id: 999 });
    stubs.failVerify = false;
    expect(first.status).toBeGreaterThanOrEqual(500);
    expect((await pay(p.txRef, 100, "USD", { id: 999 })).status).toBe(200);
    expect((await call("GET", `/billing/invoices/${inv.id}`, { token: a.token })).body.status).toBe("paid");
  });
});

describe("input handling", () => {
  it("computes money on the server and ignores client-supplied totals and status", async () => {
    const inv = await make(a, { total: 1, subtotal: 1, status: "paid", lineItems: [{ description: "x", quantity: 3, unitPrice: 10.1, total: 0 }] });
    expect(inv).toMatchObject({ status: "draft", total: 30.3, balanceDue: 30.3 });
    expect(inv.lineItems[0].total).toBe(30.3);
    const patched = await call("PATCH", `/billing/invoices/${inv.id}`, { token: a.token, body: { total: 0, balanceDue: 0, amountPaid: 99 } });
    expect(patched.body).toMatchObject({ total: 30.3, balanceDue: 30.3, amountPaid: 0 });
    expect((await call("PATCH", `/billing/invoices/${inv.id}`, { token: a.token, body: { status: "pending" } })).status).toBe(400);
  });

  it("rejects bad bodies with a readable 4xx, never a 500", async () => {
    const bad: [string, string, unknown][] = [
      ["POST", "/billing/invoices", {}], ["POST", "/billing/invoices", invoiceBody({ lineItems: [] })],
      ["POST", "/billing/invoices", invoiceBody({ lineItems: [{ description: "", quantity: 1, unitPrice: 1 }] })],
      ["POST", "/billing/invoices", invoiceBody({ dueDate: "2026-13-45" })],
      ["POST", "/billing/invoices", invoiceBody({ dueDate: day(-5) })],
      ["POST", "/billing/invoices", invoiceBody({ discountAmount: 500 })],
      ["POST", "/billing/invoices", invoiceBody({ depositAmount: 500 })],
      ["POST", "/billing/invoices", invoiceBody({ currency: "ABC" })],
      ["POST", "/billing/invoices", invoiceBody({ brand: { logoUrl: "javascript:alert(1)" } })],
      ["POST", "/clients", { name: { contains: "x" } }], ["POST", "/clients", { name: "x", email: "not-an-email" }],
      ["GET", "/billing/invoices?status=bogus", undefined], ["GET", "/clients?limit=abc&page=-1", undefined], ["GET", "/automation/reminders/log?limit=abc", undefined],
      ["POST", "/billing/ai/generate", { prompt: "x".repeat(5000) }],
      ["POST", "/auth/login", { email: { a: 1 }, password: "x" }],
    ];
    for (const [m, p, body] of bad) {
      const r = await call(m, p, { token: a.token, body });
      expect(r.status, `${m} ${p} ${JSON.stringify(body)?.slice(0, 80)} -> ${JSON.stringify(r.body)}`).toBeLessThan(500);
      if (m === "POST") {
        expect(r.status).toBeGreaterThanOrEqual(400);
        expect(r.body.message).toBeTruthy();
        expect(r.body.message).not.toMatch(/prisma|Validation failed|Invalid input/i);
      }
    }
  });

  it("escapes user text in emails", async () => {
    await sent(a, { from: { name: `<img src=x onerror=alert(1)>` }, to: { name: "X", email: "xss@example.com" } });
    const mail = await until("mail", () => stubs.outbox.find((m) => m.to === "xss@example.com"));
    expect(mail.html).not.toContain("<img");
  });

  it("a failed email leaves the invoice as a draft that can be sent again", async () => {
    const inv = await make(a, { to: { name: "Retry", email: "retry@example.com" } });
    stubs.failMail = true;
    const r1 = await call("POST", `/billing/invoices/${inv.id}/send`, { token: a.token });
    stubs.failMail = false;
    expect(r1.status).toBe(502);
    expect((await call("GET", `/billing/invoices/${inv.id}`, { token: a.token })).body.status).toBe("draft");
    expect((await call("POST", `/billing/invoices/${inv.id}/send`, { token: a.token })).status).toBe(200);
  });

  it("a double-clicked Send emails the client once", async () => {
    const inv = await make(a, { to: { name: "Dbl", email: "double@example.com" } });
    await Promise.all([1, 2, 3].map(() => call("POST", `/billing/invoices/${inv.id}/send`, { token: a.token })));
    expect(stubs.outbox.filter((m) => m.to === "double@example.com")).toHaveLength(1);
  });

  it("an invoice due today is not overdue yet", async () => {
    const inv = await sent(a, { dueDate: day() });
    expect((await call("GET", `/billing/invoices/${inv.id}`, { token: a.token })).body.status).toBe("pending");
  });

  it("explains why a sent invoice can't be deleted", async () => {
    const inv = await sent(a);
    const r = await call("DELETE", `/billing/invoices/${inv.id}`, { token: a.token });
    expect(r.status).toBe(400);
    expect(r.body.message).toMatch(/cancel/i);
    const draft = await make(a);
    expect((await call("DELETE", `/billing/invoices/${draft.id}`, { token: a.token })).status).toBe(204);
  });

  it("editing a recurring schedule doesn't re-bill a day that has passed", async () => {
    const past = new Date().getUTCDate() > 1 ? 1 : 2;
    const body = (dayOfMonth: number) => ({ frequency: "monthly", interval: 1, dayOfMonth, startDate: day(), template: { from: {}, to: { name: "C" }, lineItems: [{ description: "x", quantity: 1, unitPrice: 1 }] } });
    const rec = (await call("POST", "/billing/recurring-invoices", { token: a.token, body: body(past) })).body;
    expect(rec.nextRunDate >= day()).toBe(true);
    const patched = (await call("PATCH", `/billing/recurring-invoices/${rec.id}`, { token: a.token, body: { ...body(past), interval: 2 } })).body;
    expect(patched.nextRunDate >= day()).toBe(true);
  });
});

describe("sessions", () => {
  it("a bad refresh cookie is a 401", async () => {
    expect((await call("POST", "/auth/refresh", { headers: { cookie: "refreshToken=garbage" } })).status).toBe(401);
  });

  it("two logins in the same second both work", async () => {
    const u = await register("Twice");
    const rs = await Promise.all([1, 2, 3].map(() => call("POST", "/auth/login", { body: { email: u.email, password: "correct horse battery" } })));
    expect(rs.map((r) => r.status)).toEqual([200, 200, 200]);
  });

  it("a password reset works once, isn't stored readable, and signs out other devices", async () => {
    const u = await register("Reset");
    expect((await call("POST", "/auth/forgot-password", { body: { email: u.email } })).status).toBe(200);
    const token = stubs.outbox.at(-1).html.match(/token=([\w-]+)/)[1];
    expect(await (await prisma()).passwordResetToken.count({ where: { token } })).toBe(0);
    const reset = () => call("POST", "/auth/reset-password", { body: { token, newPassword: "a brand new password" } });
    expect((await reset()).status).toBe(200);
    expect((await reset()).status).toBe(400);
    expect((await call("POST", "/auth/refresh", { headers: { cookie: u.cookie } })).status).toBe(401);
  });
});

describe("operations", () => {
  it("health check, request ids and security headers", async () => {
    const r = await call("GET", "/health");
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: "ok", database: "ok", redis: "ok" });
    expect(r.headers.get("x-request-id")).toBeTruthy();
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("x-powered-by")).toBeNull();
  });
});
