// server/src/modules/revenue-automation/reminders/reminder.service.ts
import { reminderQueue } from "../../../config/queues";
import {
  REMINDER_RULES,
  HIGH_RISK_EXTRA_RULE,
  findRule,
  escalate,
  reminderJobId,
} from "../../../shared/constants/reminderIntervals";
import * as reminderRepository from "./reminder.repository";
import * as invoiceRepository from "../../billing/invoices/invoice.repository";
import { sendReminderEmail, renderTemplate } from "./reminder.mailer";
import { draftReminderMessage } from "./reminder.ai";
import { getCachedRisk } from "../../revenue-intelligence/risk/risk.service";
import { reminderEvents } from "./reminder.events";
import { invoiceEvents } from "../../billing/invoices/invoice.events";
import type { ReminderJobData, ReminderEligibleInvoice } from "./reminder.types";
import { logger } from "../../../shared/utils/logger";

const DAY_MS = 24 * 60 * 60 * 1000;

async function clientRiskLevel(organizationId: string, clientId?: string): Promise<"low" | "medium" | "high" | undefined> {
  if (!clientId) return undefined;
  const snapshot = await getCachedRisk(organizationId);
  return snapshot?.clients.find((c) => c.clientId === clientId)?.riskLevel;
}

export async function scheduleRemindersForInvoice(
  invoiceId: string,
  organizationId: string,
  dueDate: Date,
  clientId?: string
): Promise<void> {
  const now = Date.now();
  const highRisk = (await clientRiskLevel(organizationId, clientId)) === "high";

  for (const rule of REMINDER_RULES) {
    const runAt = dueDate.getTime() + rule.offsetDays * DAY_MS;
    const delay = runAt - now;
    if (delay < 0) continue;

    const data: ReminderJobData = { invoiceId, organizationId, ruleId: rule.id, toneBoost: highRisk };
    await reminderQueue.add("send", data, { jobId: reminderJobId(invoiceId, rule.id), delay });
  }

  // A client whose payment history is risky earns one extra early nudge, a
  // week before the due date, on top of the normal cadence.
  if (highRisk) {
    const runAt = dueDate.getTime() + HIGH_RISK_EXTRA_RULE.offsetDays * DAY_MS;
    const delay = runAt - now;
    if (delay >= 0) {
      const data: ReminderJobData = { invoiceId, organizationId, ruleId: HIGH_RISK_EXTRA_RULE.id, toneBoost: true };
      await reminderQueue.add("send", data, { jobId: reminderJobId(invoiceId, HIGH_RISK_EXTRA_RULE.id), delay });
    }
  }
}

export async function cancelRemindersForInvoice(invoiceId: string): Promise<void> {
  const ruleIds = [...REMINDER_RULES.map((r) => r.id), HIGH_RISK_EXTRA_RULE.id];
  for (const ruleId of ruleIds) {
    const job = await reminderQueue.getJob(reminderJobId(invoiceId, ruleId));
    if (!job) continue;

    const state = await job.getState();
    if (state === "delayed" || state === "waiting") {
      await job.remove();
    }
  }
}

async function buildHistoryContext(invoice: ReminderEligibleInvoice) {
  const daysPastDue = Math.round((Date.now() - invoice.dueDate.getTime()) / DAY_MS);
  const snapshot = await getCachedRisk(invoice.organizationId);
  const clientScore = invoice.clientId ? snapshot?.clients.find((c) => c.clientId === invoice.clientId) : undefined;
  return {
    daysPastDue,
    riskLevel: clientScore?.riskLevel,
    lateRatio: clientScore?.lateRatio,
    overdueInvoiceCount: clientScore?.overdueInvoiceCount,
  };
}

export async function processSendReminderJob(data: ReminderJobData): Promise<void> {
  const rule = findRule(data.ruleId);
  if (!rule) {
    logger.warn({ data }, "[reminder.service] unknown rule id, dropping job");
    return;
  }

  const invoice = await reminderRepository.getInvoiceForReminder(data.invoiceId);
  if (!invoice || invoice.balanceDue <= 0 || ["paid", "cancelled", "draft"].includes(invoice.status)) {
    reminderEvents.emitReminderSkipped({ ...data, reason: "invoice no longer owes money" });
    return;
  }
  if (await reminderRepository.wasReminderSent(invoice.id, rule.id)) {
    reminderEvents.emitReminderSkipped({ ...data, reason: "already sent" });
    return;
  }

  if (!invoice.clientEmail) {
    const reason = "this client has no email address";
    reminderEvents.emitReminderSkipped({ ...data, reason });
    await reminderRepository.createReminderLog({
      invoiceId: invoice.id, organizationId: invoice.organizationId, ruleId: rule.id,
      stage: rule.stage, channel: "email", status: "skipped", reason,
    });
    return;
  }

  const override = await reminderRepository.getRuleOverride(invoice.organizationId, rule.id);
  if (!override.automationEnabled || !override.ruleEnabled) {
    const reason = !override.automationEnabled ? "reminders are turned off" : "this reminder is turned off";
    reminderEvents.emitReminderSkipped({ ...data, reason });
    await reminderRepository.createReminderLog({
      invoiceId: invoice.id, organizationId: invoice.organizationId, ruleId: rule.id,
      stage: rule.stage, channel: "email", status: "skipped", reason,
    });
    return;
  }

  const stage = data.toneBoost ? escalate(rule.stage) : rule.stage;

  try {
    const history = await buildHistoryContext(invoice);
    const aiDraft = await draftReminderMessage({ invoice, rule, stage, history });
    const draft = aiDraft ?? (override.template ? renderTemplate(override.template, invoice) : undefined);

    const { subject } = await sendReminderEmail(invoice, rule, draft);

    await reminderRepository.createReminderLog({
      invoiceId: invoice.id,
      organizationId: invoice.organizationId,
      ruleId: rule.id,
      stage,
      channel: "email", // the only channel that sends today
      status: "sent",
      subject,
      aiGenerated: !!aiDraft,
    });

    reminderEvents.emitReminderSent(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    reminderEvents.emitReminderFailed({ ...data, error: message });
    await reminderRepository.createReminderLog({
      invoiceId: invoice.id, organizationId: invoice.organizationId, ruleId: rule.id,
      stage, channel: "email", status: "failed", reason: message,
    });
    throw err;
  }
}

/** How late a missed reminder may still go out. Long enough to cover a
 *  weekend of downtime, short enough that old invoices never get a surprise
 *  "final notice" when the system comes back. */
const CATCH_UP_WINDOW_MS = 3 * DAY_MS;

/** Safety net for reminders whose queue job was lost. Only the latest step an
 *  invoice missed is sent, never the whole backlog, and never one that's
 *  already in the log or that fell due before the invoice was sent. */
export async function runMissedReminderSweep(): Promise<{ scheduled: number }> {
  const candidates = await reminderRepository.findReminderCandidates();
  const now = Date.now();
  let scheduled = 0;

  for (const invoice of candidates) {
    if (!invoice.sentAt) continue;

    const [missed] = REMINDER_RULES
      .map((rule) => ({ rule, runAt: invoice.dueDate.getTime() + rule.offsetDays * DAY_MS }))
      .filter(({ runAt }) => runAt <= now && now - runAt <= CATCH_UP_WINDOW_MS && runAt >= invoice.sentAt!.getTime())
      .slice(-1);
    if (!missed) continue;

    const jobId = reminderJobId(invoice.id, missed.rule.id);
    if (await reminderQueue.getJob(jobId)) continue;
    if ((await reminderRepository.getHandledRuleIds(invoice.id)).has(missed.rule.id)) continue;

    const data: ReminderJobData = { invoiceId: invoice.id, organizationId: invoice.organizationId, ruleId: missed.rule.id };
    await reminderQueue.add("send", data, { jobId, delay: 0 });
    scheduled += 1;
  }

  return { scheduled };
}

/** Daily job: flips any invoice whose due date has passed from
 *  pending/viewed/partially_paid to overdue, so the status column reflects
 *  reality without waiting for someone to open the invoice. */
export async function runOverdueDetection(): Promise<{ markedOverdue: number }> {
  const { count, byOrganization } = await invoiceRepository.markOverdueInvoices();
  for (const [organizationId, orgCount] of byOrganization) {
    invoiceEvents.emitInvoicesOverdue({ organizationId, count: orgCount });
  }
  return { markedOverdue: count };
}