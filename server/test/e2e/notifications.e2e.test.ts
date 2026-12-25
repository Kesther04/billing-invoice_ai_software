import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Account, call, day, invoiceBody, latestPayment, pay, prisma, register, startApp, stopApp, stubs, until } from "./helpers";

beforeAll(() => startApp({ jobs: true }));
afterAll(stopApp);

const list = async (acc: { token: string }) => (await call("GET", "/notifications", { token: acc.token })).body;
const seen = (acc: { token: string }, upTo: string) => call("POST", "/notifications/seen", { token: acc.token, body: { upTo } });
/** Notifications are saved just after the reply that caused them. */
const have = (acc: { token: string }, n: number) =>
  until(`${n} notifications`, async () => { const r = await list(acc); return r.items.length >= n ? r : null; });
const settle = () => new Promise((r) => setTimeout(r, 300));

async function sendInvoice(acc: Account, over = {}) {
  const inv = (await call("POST", "/billing/invoices", { token: acc.token, body: invoiceBody(over) })).body;
  const r = await call("POST", `/billing/invoices/${inv.id}/send`, { token: acc.token });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body;
}

describe("notifications", () => {
  it("reports a client opening and paying an invoice, once each", async () => {
    const acc = await register("Nora", "Nora & Co");
    const other = await register("Stranger");
    const inv = await sendInvoice(acc, { depositAmount: 40 });
    expect(await list(acc)).toEqual({ unread: 0, items: [] }); // sending it isn't news

    const open = () => call("POST", `/billing/invoices/public/${inv.publicToken}/view`);
    await Promise.all([open(), open()]);
    await open();
    const deposit = await latestPayment(inv.id);
    await have(acc, 1);
    const first = await pay(deposit.txRef, 40, "USD");
    await pay(deposit.txRef, 40, "USD", { id: first.id }); // Flutterwave repeating itself
    await until("balance link", async () => (await latestPayment(inv.id)).id !== deposit.id);
    await have(acc, 2);
    await pay((await latestPayment(inv.id)).txRef, 60, "USD");
    await have(acc, 3);
    await settle();

    const r = await list(acc);
    expect(r.unread).toBe(3);
    expect(r.items.map((n: any) => [n.type, n.amount, n.balanceDue])).toEqual([
      ["payment_received", 60, 0], ["payment_received", 40, 60], ["invoice_viewed", null, null],
    ]);
    expect(r.items[0]).toMatchObject({ clientName: "Client Co", invoiceNumber: inv.invoiceNumber, invoiceId: inv.id, currency: "USD", isNew: true });
    expect(await list(other)).toEqual({ unread: 0, items: [] });
  });

  it("tracks what each person has seen, and never goes backwards", async () => {
    const admin = await register("Ada", "Ada Ltd");
    const code = (await call("GET", "/account", { token: admin.token })).body.data.inviteCode;
    const join = async (email: string) => ({ token: (await call("POST", "/auth/register/join-org", {
      body: { name: "M", email, password: "correct horse battery", inviteCode: code } })).body.data.accessToken as string });
    const early = await join(`early-${Date.now()}@example.com`);

    for (let i = 1; i <= 2; i++) {
      const inv = await sendInvoice(admin);
      await call("POST", `/billing/invoices/public/${inv.publicToken}/view`);
      await have(admin, i);
    }
    const { items } = await list(admin);
    expect((await seen(admin, items[1].createdAt)).status).toBe(204);
    expect(await list(admin)).toMatchObject({ unread: 1, items: [{ isNew: true }, { isNew: false }] });
    await seen(admin, items[0].createdAt);
    await seen(admin, items[1].createdAt); // a slow request from another tab
    expect((await list(admin)).unread).toBe(0);
    expect((await list(early)).unread).toBe(2); // a teammate's own count is untouched
    expect((await list(await join(`late-${Date.now()}@example.com`))).unread).toBe(0); // no backlog for someone new
    // A date in the future can't hide notifications that haven't happened yet.
    await seen(admin, "2999-01-01T00:00:00.000Z");
    const inv = await sendInvoice(admin);
    await call("POST", `/billing/invoices/public/${inv.publicToken}/view`);
    await have(admin, 3);
    expect((await list(admin)).unread).toBe(1);
  });

  it("reports overdue invoices, recurring drafts and reminders that never sent", async () => {
    const acc = await register("Omar");
    const db = await prisma();
    const inv = await sendInvoice(acc);
    await db.invoice.update({ where: { id: inv.id }, data: { dueDate: new Date(`${day(-1)}T00:00:00Z`) } });
    const svc = await import("../../src/modules/revenue-automation/reminders/reminder.service");
    await svc.runOverdueDetection();
    await svc.runOverdueDetection();
    expect((await have(acc, 1)).items[0]).toMatchObject({ type: "invoice_overdue", amount: 100 });

    const { reminderQueue } = await import("../../src/config/queues");
    stubs.failMail = true;
    try {
      const data = { invoiceId: inv.id, organizationId: acc.orgId, ruleId: "on-due" };
      await reminderQueue.add("send", data, { attempts: 2, backoff: { type: "fixed", delay: 1500 } });
      await until("first failed attempt", async () => (await db.reminderLog.count({ where: { invoiceId: inv.id, status: "failed" } })) === 1);
      await settle();
      expect((await list(acc)).items).toHaveLength(1); // it's going to try again
      expect((await have(acc, 2)).items[0].type).toBe("reminder_failed");
    } finally { stubs.failMail = false; }

    const rec = await call("POST", "/billing/recurring-invoices", { token: acc.token, body: {
      clientId: null, frequency: "monthly", startDate: day(),
      template: { from: {}, to: { name: "Retainer Co" }, lineItems: [{ description: "x", quantity: 1, unitPrice: 75 }] } } });
    expect(rec.status, JSON.stringify(rec.body)).toBe(201);
    const { generateDueInvoices } = await import("../../src/modules/billing/recurring/recurring.generator");
    await generateDueInvoices(new Date(Date.now() + 86_400_000), acc.orgId);
    const draft = (await have(acc, 3)).items[0];
    expect(draft).toMatchObject({ type: "draft_ready", amount: 75, clientName: "Retainer Co" });
    // Deleting the draft takes its notification along, so no link goes nowhere.
    expect((await call("DELETE", `/billing/invoices/${draft.invoiceId}`, { token: acc.token })).status).toBe(204);
    expect((await list(acc)).items).toHaveLength(2);
  });

  it("needs a signed-in user and a real date", async () => {
    expect((await call("GET", "/notifications")).status).toBe(401);
    const acc = await register("Val");
    expect((await call("POST", "/notifications/seen", { token: acc.token, body: { upTo: "yesterday" } })).status).toBe(422);
  });
});
