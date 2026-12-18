// server/src/modules/revenue-automation/reminders/reminder.service.ts
import { reminderQueue } from "../../../config/queues";
import { REMINDER_RULES, reminderJobId } from "../../../shared/constants/reminderIntervals";
import * as reminderRepository from "./reminder.repository";
import { sendReminderEmail } from "./reminder.mailer";
import { reminderEvents } from "./reminder.events";
import type { ReminderJobData } from "./reminder.types";
import { logger } from "../../../shared/utils/logger";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Called when an invoice is sent (reminder.listeners, on invoiceEvents'
 *  "invoice.sent") — schedules one delayed job per rule whose moment
 *  hasn't already passed. Each job's id is deterministic
 *  (`reminder:{invoiceId}:{ruleId}`), so re-running this for the same
 *  invoice just no-ops on the duplicates instead of double-booking. */
export async function scheduleRemindersForInvoice(
  invoiceId: string,
  organizationId: string,
  dueDate: Date
): Promise<void> {
  const now = Date.now();

  for (const rule of REMINDER_RULES) {
    const runAt = dueDate.getTime() + rule.offsetDays * DAY_MS;
    const delay = runAt - now;
    if (delay < 0) continue; // this rule's moment has already passed — the missed-reminder sweep covers it if still relevant

    const data: ReminderJobData = { invoiceId, organizationId, ruleId: rule.id };
    await reminderQueue.add("send", data, {
      jobId: reminderJobId(invoiceId, rule.id),
      delay,
    });
  }
}

/** Called when an invoice is fully paid (reminder.listeners, on
 *  paymentEvents' "invoice.paid") — removes whichever reminder jobs are
 *  still waiting/delayed. A job already being processed is left alone;
 *  processSendReminderJob's own freshness check is the backstop for that
 *  race. */
export async function cancelRemindersForInvoice(invoiceId: string): Promise<void> {
  for (const rule of REMINDER_RULES) {
    const job = await reminderQueue.getJob(reminderJobId(invoiceId, rule.id));
    if (!job) continue;

    const state = await job.getState();
    if (state === "delayed" || state === "waiting") {
      await job.remove();
    }
  }
}

/** The "send" job body (reminder.worker). Re-reads the invoice fresh —
 *  never trusts the job payload for anything money- or status-related,
 *  since time has passed since it was scheduled. */
export async function processSendReminderJob(data: ReminderJobData): Promise<void> {
  const rule = REMINDER_RULES.find((r) => r.id === data.ruleId);
  if (!rule) {
    logger.warn({ data }, "[reminder.service] unknown rule id, dropping job");
    return;
  }

  const invoice = await reminderRepository.getInvoiceForReminder(data.invoiceId);
  if (!invoice || invoice.balanceDue <= 0 || invoice.status === "paid" || invoice.status === "cancelled") {
    reminderEvents.emitReminderSkipped({ ...data, reason: "invoice no longer owes money" });
    return;
  }
  if (!invoice.clientEmail) {
    reminderEvents.emitReminderSkipped({ ...data, reason: "no recipient email on file" });
    return;
  }

  try {
    await sendReminderEmail(invoice, rule);
    reminderEvents.emitReminderSent(data);
  } catch (err) {
    reminderEvents.emitReminderFailed({ ...data, error: err instanceof Error ? err.message : "Unknown error" });
    throw err; // rethrow so BullMQ retries it with backoff instead of treating it as handled
  }
}

/** Safety-net sweep ("sweep-missed", every 30 min). Covers invoices that
 *  never got an event-driven schedule — sent before this feature existed,
 *  or whose schedule call silently failed — by finding any rule whose
 *  moment has already arrived with no job recorded under its
 *  deterministic id. */
export async function runMissedReminderSweep(): Promise<{ scheduled: number }> {
  const candidates = await reminderRepository.findReminderCandidates();
  const now = Date.now();
  let scheduled = 0;

  for (const invoice of candidates) {
    for (const rule of REMINDER_RULES) {
      const runAt = invoice.dueDate.getTime() + rule.offsetDays * DAY_MS;
      if (runAt > now) continue; // not due yet — its own scheduled job (if any) will fire on time

      const jobId = reminderJobId(invoice.id, rule.id);
      const existing = await reminderQueue.getJob(jobId);
      if (existing) continue; // already scheduled, sent, or attempted (and still within removeOn* retention)

      const data: ReminderJobData = { invoiceId: invoice.id, organizationId: invoice.organizationId, ruleId: rule.id };
      await reminderQueue.add("send", data, { jobId, delay: 0 });
      scheduled += 1;
    }
  }

  return { scheduled };
}