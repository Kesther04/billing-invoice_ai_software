// server/src/modules/revenue-automation/reminders/reminder.listeners.ts
import { invoiceEvents } from "../../billing/invoices/invoice.events";
import { paymentEvents } from "../payments/payment.events";
import * as reminderService from "./reminder.service";
import { logger } from "../../../shared/utils/logger";

export function registerReminderListeners(): void {
  invoiceEvents.on("invoice.sent", ({ invoiceId, organizationId, dueDate, clientId }) => {
    reminderService
      .scheduleRemindersForInvoice(invoiceId, organizationId, new Date(dueDate), clientId)
      .catch((err) => logger.error({ err, invoiceId }, "[reminder.listeners] failed to schedule reminders"));
  });

  paymentEvents.on("invoice.paid", ({ invoiceId }) => {
    reminderService
      .cancelRemindersForInvoice(invoiceId)
      .catch((err) => logger.error({ err, invoiceId }, "[reminder.listeners] failed to cancel reminders"));
  });

  // A manual status change straight to paid/cancelled (not through the
  // Flutterwave webhook) needs the same cleanup as a confirmed payment.
  invoiceEvents.on("invoice.settled", ({ invoiceId }) => {
    reminderService
      .cancelRemindersForInvoice(invoiceId)
      .catch((err) => logger.error({ err, invoiceId }, "[reminder.listeners] failed to cancel reminders"));
  });
}