// The whole product loop (create, send, view, remind, pay, forecast) for
// five different kinds of customer.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Account, call, day, invoiceBody, latestPayment, pay, prisma, register, startApp, stopApp, stubs, until } from "./helpers";

beforeAll(() => startApp({ jobs: true }));
afterAll(stopApp);

async function create(acc: Account, over: Record<string, unknown>) {
  const r = await call("POST", "/billing/invoices", { token: acc.token, body: invoiceBody(over) });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body;
}

async function send(acc: Account, id: string) {
  const r = await call("POST", `/billing/invoices/${id}/send`, { token: acc.token });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  expect(r.body.publicToken).toBeTruthy();
  expect(r.body.paymentLink).toContain("checkout.flutterwave.com");
  return r.body;
}

async function view(publicToken: string) {
  const page = await call("GET", `/billing/invoices/public/${publicToken}`);
  expect(page.status).toBe(200);
  expect((await call("POST", `/billing/invoices/public/${publicToken}/view`)).status).toBe(204);
  return page.body;
}

const get = async (acc: Account, id: string) => (await call("GET", `/billing/invoices/${id}`, { token: acc.token })).body;

/** Fast-forwards one scheduled reminder and returns the email it produced. */
async function remind(invoiceId: string, ruleId: string, to: string) {
  const { reminderQueue } = await import("../../src/config/queues");
  const job = await until(`${ruleId} to be scheduled`, () => reminderQueue.getJob(`reminder:${invoiceId}:${ruleId}`));
  const before = stubs.outbox.length;
  await job.promote();
  return until(`${ruleId} email`, () => stubs.outbox.slice(before).find((m) => m.to === to));
}

const forecast = async (acc: Account) => (await call("POST", "/revenue/forecast/refresh", { token: acc.token })).body;
const analytics = async (acc: Account) => (await call("GET", "/revenue/analytics", { token: acc.token })).body;

describe("five profiles, full flow", () => {
  it("1. Lagos freelance designer: manual NGN invoice, paid in full", async () => {
    const acc = await register("Ada Obi");
    const inv = await create(acc, {
      currency: "NGN", to: { name: "Zuma Foods", email: "pay@zuma.example" },
      lineItems: [{ description: "Logo design", quantity: 2, unitPrice: 150_000 }], taxRate: 7.5,
    });
    expect(inv).toMatchObject({ status: "draft", subtotal: 300_000, taxAmount: 22_500, total: 322_500, balanceDue: 322_500 });

    const sent = await send(acc, inv.id);
    expect(stubs.outbox.at(-1)).toMatchObject({ to: "pay@zuma.example", replyTo: acc.email });
    expect((await view(sent.publicToken)).total).toBe(322_500);
    expect((await get(acc, inv.id)).status).toBe("viewed");

    const mail = await remind(inv.id, "before-3", "pay@zuma.example");
    expect(mail).toMatchObject({ replyTo: acc.email }); // clients are asked to reply
    expect(mail.html).toContain(`/invoice/${sent.publicToken}`);
    const log = await until("reminder log", async () => {
      const r = await call("GET", "/automation/reminders/log", { token: acc.token });
      return r.body.length ? r.body : null;
    });
    expect(log[0]).toMatchObject({ status: "sent", clientName: "Zuma Foods" });

    const p = await latestPayment(inv.id);
    expect((await pay(p.txRef, 322_500, "NGN")).status).toBe(200);
    expect(await get(acc, inv.id)).toMatchObject({ status: "paid", balanceDue: 0, amountPaid: 322_500 });

    const a = await analytics(acc);
    expect(a.overview).toMatchObject({ currency: "NGN", totalRevenue: 322_500, pendingRevenue: 0 });
    // Paying cancels the reminders still queued.
    const { reminderQueue } = await import("../../src/config/queues");
    await until("reminders cancelled", async () => !(await reminderQueue.getJob(`reminder:${inv.id}:after-14`)));
  });

  it("2. London agency: GBP deposit invoice, deposit then balance", async () => {
    const acc = await register("Sam Reid", "Northbank Studio");
    const inv = await create(acc, {
      currency: "GBP", to: { name: "Hale & Co", email: "ap@hale.example" }, taxRate: 20, depositAmount: 600,
      lineItems: [{ description: "Website", quantity: 1, unitPrice: 2000 }],
    });
    const sent = await send(acc, inv.id);
    const deposit = await latestPayment(inv.id);
    expect(deposit).toMatchObject({ amount: 600, kind: "deposit" });
    expect(stubs.outbox.at(-1).html).toContain("£600");
    await view(sent.publicToken);

    await pay(deposit.txRef, 600, "GBP");
    expect(await get(acc, inv.id)).toMatchObject({ status: "partially_paid", amountPaid: 600, balanceDue: 1800 });

    // The client can pay the rest from the same page: the link now covers the balance.
    const page = await until("balance link", async () => {
      const b = (await call("GET", `/billing/invoices/public/${sent.publicToken}`)).body;
      return b.paymentLink && b.paymentLink !== sent.paymentLink ? b : null;
    });
    expect(page.paymentLinkAmount).toBe(1800);
    await remind(inv.id, "on-due", "ap@hale.example");

    const balance = await latestPayment(inv.id);
    await pay(balance.txRef, 1800, "GBP");
    expect(await get(acc, inv.id)).toMatchObject({ status: "paid", balanceDue: 0, amountPaid: 2400 });
  });

  it("3. US consultant: invoice drafted by AI, with a discount", async () => {
    const acc = await register("Jo Park");
    // The model gets the sums and the currency format wrong; we must not store them.
    stubs.aiInvoice = {
      fromParty: { name: "Someone Else" }, toParty: { name: "Acme", email: "billing@acme.example" },
      lineItems: [{ description: "Consulting", quantity: 10, unitPrice: 120, total: 999 }],
      subtotal: 999, taxRate: 0, taxAmount: 0, discountAmount: 200, total: 5, currency: "usd", issueDate: null, dueDate: "soon",
    };
    const gen = await call("POST", "/billing/ai/generate", { token: acc.token, body: { prompt: "10 hours consulting for Acme at $120, $200 off" } });
    expect(gen.status, JSON.stringify(gen.body)).toBe(200);
    const inv = await get(acc, gen.body.invoiceId);
    expect(inv).toMatchObject({ currency: "USD", subtotal: 1200, total: 1000, balanceDue: 1000, from: { name: "Jo Park" } });
    expect(inv.dueDate > inv.issueDate).toBe(true);

    const sent = await send(acc, inv.id);
    await view(sent.publicToken);
    stubs.aiReminder = { subject: "Friendly reminder", body: "Hi Acme, $1,000.00 is due soon." };
    expect((await remind(inv.id, "before-3", "billing@acme.example")).subject).toBe("Friendly reminder");
    // An invented amount is thrown away in favour of the template.
    stubs.aiReminder = { subject: "Pay", body: "You owe $4,000.00" };
    expect((await remind(inv.id, "on-due", "billing@acme.example")).html).not.toContain("4,000");
    stubs.aiReminder = null;

    await pay((await latestPayment(inv.id)).txRef, 1000, "USD");
    expect((await get(acc, inv.id)).status).toBe("paid");
  });

  it("4. Nairobi agency: monthly KES retainer from a recurring schedule", async () => {
    const acc = await register("Wanjiru K", "Savanna Media");
    const rec = await call("POST", "/billing/recurring-invoices", {
      token: acc.token,
      body: {
        clientId: null, frequency: "monthly", startDate: day(),
        template: {
          from: { name: "Savanna Media" }, to: { name: "Tembo Ltd", email: "fin@tembo.example" }, currency: "KES",
          lineItems: [{ description: "Retainer", quantity: 1, unitPrice: 80_000 }], taxRate: 16, discountAmount: 0, dueInDays: 7,
        },
      },
    });
    expect(rec.status, JSON.stringify(rec.body)).toBe(201);
    const { generateDueInvoices } = await import("../../src/modules/billing/recurring/recurring.generator");
    const noonPassed = new Date(Date.now() + 86_400_000);
    await generateDueInvoices(noonPassed);
    await generateDueInvoices(noonPassed); // a second sweep must not bill twice
    const list = (await call("GET", "/billing/invoices", { token: acc.token })).body;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ total: 92_800, currency: "KES", recurringInvoiceId: rec.body.id });

    const sent = await send(acc, list[0].id);
    await view(sent.publicToken);
    await remind(sent.id, "before-3", "fin@tembo.example");
    // Next month's retainer shows up in the forecast even once this one is paid.
    await pay((await latestPayment(sent.id)).txRef, 92_800, "KES");
    const f = await forecast(acc);
    expect(f.currency).toBe("KES");
    expect(JSON.stringify(f.forecast)).toContain("92800");
  });

  it("5. Cape Town freelancer: late client, part payment, cash shortage warning", async () => {
    const acc = await register("Thabo M");
    const inv = await create(acc, {
      currency: "ZAR", to: { name: "Slow Payer", email: "ap@slow.example" },
      lineItems: [{ description: "Photography", quantity: 1, unitPrice: 10_000 }],
    });
    const sent = await send(acc, inv.id);
    await view(sent.publicToken);

    // Twenty days pass.
    const db = await prisma();
    const ago = (n: number) => new Date(`${day(-n)}T00:00:00Z`);
    await db.invoice.update({ where: { id: inv.id }, data: { sentAt: ago(20), issueDate: ago(20), dueDate: ago(3) } });
    const svc = await import("../../src/modules/revenue-automation/reminders/reminder.service");
    await svc.runOverdueDetection();
    expect((await get(acc, inv.id)).status).toBe("overdue");
    const mail = await remind(inv.id, "after-3", "ap@slow.example");
    expect(mail.html).toContain("10,000");

    const link = await call("POST", "/payment-links", { token: acc.token, body: { invoiceId: inv.id, amount: 4000 } });
    expect(link.body).toMatchObject({ amount: 4000, kind: "partial" });
    await pay((await db.payment.findFirstOrThrow({ where: { checkoutUrl: link.body.url } })).txRef, 4000, "ZAR");
    expect(await get(acc, inv.id)).toMatchObject({ amountPaid: 4000, balanceDue: 6000 });

    const s = await call("PUT", "/revenue/cashflow/settings", {
      token: acc.token, body: { currency: "ZAR", currentBalance: 1000, monthlyExpenses: 60_000, minimumBuffer: 500 },
    });
    expect(s.status).toBe(200);
    expect(s.body.forecast.cashShortage.status).not.toBe("ok");
    const risk = (await call("POST", "/revenue/risk/recompute", { token: acc.token })).body;
    expect(risk.clients[0]).toMatchObject({ clientName: "Slow Payer" });
  });
});
