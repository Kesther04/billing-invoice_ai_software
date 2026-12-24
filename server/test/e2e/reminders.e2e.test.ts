import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Account, call, day, invoiceBody, prisma, register, startApp, stopApp, stubs, until } from "./helpers";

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
  // Scheduling happens just after the reply; wait for the last step to be queued.
  const { reminderQueue } = await import("../../src/config/queues");
  await until("reminders scheduled", () => reminderQueue.getJob(`reminder:${id}:after-14`));
  return r.body;
}

describe("reminder safety", () => {
  it("never sends the same reminder twice, or a backlog of old ones", async () => {
    const acc = await register("Repeat Test");
    const db = await prisma();
    const svc = await import("../../src/modules/revenue-automation/reminders/reminder.service");
    const { reminderQueue } = await import("../../src/config/queues");
    const inv = await create(acc, { to: { name: "R", email: "repeat@example.com" } });
    await send(acc, inv.id);
    const ago = (n: number) => new Date(`${day(-n)}T00:00:00Z`);
    await db.invoice.update({ where: { id: inv.id }, data: { sentAt: ago(30), issueDate: ago(30), dueDate: ago(8) } });

    const wipe = async () => { for (const j of await reminderQueue.getJobs()) if (j.data.invoiceId === inv.id) await j.remove().catch(() => {}); };
    const mails = () => stubs.outbox.filter((m) => m.to === "repeat@example.com" && !m.subject.includes(" from ")).length;
    await wipe();
    await svc.runMissedReminderSweep();
    await until("catch-up reminder", () => mails() >= 1);
    await new Promise((r) => setTimeout(r, 500));
    expect(mails()).toBe(1); // only the most recent missed step

    await wipe(); // what Redis does after 24 hours
    await svc.runMissedReminderSweep();
    await new Promise((r) => setTimeout(r, 500));
    expect(mails()).toBe(1);

    // An invoice months overdue doesn't suddenly get chased.
    const old = await create(acc, { to: { name: "Old", email: "old@example.com" } });
    await send(acc, old.id);
    await db.invoice.update({ where: { id: old.id }, data: { sentAt: ago(200), dueDate: ago(150) } });
    for (const j of await reminderQueue.getJobs()) if (j.data.invoiceId === old.id) await j.remove().catch(() => {});
    await svc.runMissedReminderSweep();
    await new Promise((r) => setTimeout(r, 300));
    expect(stubs.outbox.filter((m) => m.to === "old@example.com")).toHaveLength(1); // the invoice itself
  });
});
