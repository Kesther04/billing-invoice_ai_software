// src/modules/notifications/notification.listeners.ts
import { invoiceEvents, type InvoicesOverdueEvent, type InvoiceViewedEvent, type RecurringDraftEvent } from "../billing/invoices/invoice.events";
import { paymentEvents, type InvoicePaymentEvent } from "../revenue-automation/payments/payment.events";
import { reminderEvents, type ReminderOutcomeEvent } from "../revenue-automation/reminders/reminder.events";
import { createNotifications, type NewNotification } from "./notification.repository";
import { logger } from "../../shared/utils/logger";

function notify(...notifications: NewNotification[]): void {
  createNotifications(notifications).catch((err) =>
    logger.error({ err, dedupeKeys: notifications.map((n) => n.dedupeKey) }, "[notifications] could not be saved")
  );
}

/** Only things that happen without the user. What they did themselves
 *  (sending, cancelling, marking as paid) isn't news to them. */
export function registerNotificationListeners(): void {
  invoiceEvents.on("invoice.viewed", ({ invoiceId, organizationId }: InvoiceViewedEvent) =>
    notify({ type: "invoice_viewed", invoiceId, organizationId, dedupeKey: `viewed:${invoiceId}` })
  );

  invoiceEvents.on("invoices.overdue", ({ organizationId, invoices }: InvoicesOverdueEvent) =>
    notify(...invoices.map((i) => ({
      type: "invoice_overdue" as const, invoiceId: i.id, organizationId, amount: i.balanceDue, dedupeKey: `overdue:${i.id}`,
    })))
  );

  invoiceEvents.on("invoice.recurring_draft", ({ invoiceId, organizationId, total }: RecurringDraftEvent) =>
    notify({ type: "draft_ready", invoiceId, organizationId, amount: total, dedupeKey: `draft:${invoiceId}` })
  );

  const paid = ({ invoiceId, organizationId, paymentId, amount, balanceDue }: InvoicePaymentEvent) =>
    notify({ type: "payment_received", invoiceId, organizationId, amount, balanceDue, dedupeKey: `payment:${paymentId}` });
  paymentEvents.on("invoice.paid", paid);
  paymentEvents.on("invoice.partially_paid", paid);

  reminderEvents.on("reminder.gave_up", ({ invoiceId, organizationId, ruleId }: ReminderOutcomeEvent) =>
    notify({ type: "reminder_failed", invoiceId, organizationId, dedupeKey: `reminder-failed:${invoiceId}:${ruleId}` })
  );
}
