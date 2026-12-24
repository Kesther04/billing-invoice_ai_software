// server/src/modules/revenue-intelligence/forecast/forecast.listeners.ts
import { paymentEvents } from "../../revenue-automation/payments/payment.events";
import { invoiceEvents } from "../../billing/invoices/invoice.events";
import { enqueueForecastRecalculation } from "./forecast.service";
import type { ForecastJobData } from "./forecast.types";
import { logger } from "../../../shared/utils/logger";

function enqueue(data: ForecastJobData): void {
  enqueueForecastRecalculation(data).catch((err) =>
    logger.error({ err, ...data }, "[forecast.listeners] failed to enqueue forecast refresh")
  );
}

/**
 * Refresh an organization's forecast whenever what it's owed changes: a new
 * invoice goes out, money comes in (full or partial), an invoice is marked
 * paid/cancelled by hand, or the overdue sweep ages invoices. The nightly
 * "compute" cron rolls every forecast forward a day as a safety net.
 */
export function registerForecastListeners(): void {
  invoiceEvents.on("invoice.sent", ({ organizationId }) => enqueue({ organizationId, reason: "sent" }));
  invoiceEvents.on("invoice.settled", ({ organizationId }) => enqueue({ organizationId, reason: "settled" }));
  invoiceEvents.on("invoices.overdue", ({ organizationId }) => enqueue({ organizationId, reason: "overdue" }));
  paymentEvents.on("invoice.paid", ({ organizationId }) => enqueue({ organizationId, reason: "payment" }));
  paymentEvents.on("invoice.partially_paid", ({ organizationId }) => enqueue({ organizationId, reason: "partial_payment" }));
}
