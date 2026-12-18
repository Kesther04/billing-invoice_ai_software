// server/src/modules/revenue-automation/reminders/reminder.listeners.ts
import { invoiceEvents } from "../../billing/invoices/invoice.events";
import { paymentEvents } from "../payments/payment.events";
import * as reminderService from "./reminder.service";
import { logger } from "../../../shared/utils/logger";

/**
 * Wires the reminders module into the rest of the app purely through
 * events — billing and payments never import anything from
 * revenue-automation/reminders, they just emit on their own buses.
 * Call once at boot (jobs/index.ts).
 */
export function registerReminderListeners(): void {
  invoiceEvents.on("invoice.sent", ({ invoiceId, organizationId, dueDate }) => {
    reminderService
      .scheduleRemindersForInvoice(invoiceId, organizationId, new Date(dueDate))
      .catch((err) => logger.error({ err, invoiceId }, "[reminder.listeners] failed to schedule reminders"));
  });

  paymentEvents.on("invoice.paid", ({ invoiceId }) => {
    reminderService
      .cancelRemindersForInvoice(invoiceId)
      .catch((err) => logger.error({ err, invoiceId }, "[reminder.listeners] failed to cancel reminders"));
  });
}