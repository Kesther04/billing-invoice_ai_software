// server/src/modules/revenue-intelligence/risk/risk.listeners.ts
import { paymentEvents } from "../../revenue-automation/payments/payment.events";
import { invoiceEvents } from "../../billing/invoices/invoice.events";
import { enqueueRiskRecalculation } from "./risk.service";
import type { RiskScoringJobData } from "./risk.types";
import { logger } from "../../../shared/utils/logger";

function enqueue(data: RiskScoringJobData): void {
  enqueueRiskRecalculation(data).catch((err) =>
    logger.error({ err, ...data }, "[risk.listeners] failed to enqueue risk recalculation")
  );
}

/**
 * Rescore an organization's clients whenever something that feeds the
 * score changes: a confirmed payment (full or partial), a manual
 * paid/cancelled status change, or the overdue sweep flipping invoices.
 * The nightly "compute" cron stays as a safety net.
 */
export function registerRiskListeners(): void {
  paymentEvents.on("invoice.paid", ({ organizationId }) => {
    enqueue({ organizationId, reason: "payment" });
  });

  paymentEvents.on("invoice.partially_paid", ({ organizationId }) => {
    enqueue({ organizationId, reason: "partial_payment" });
  });

  invoiceEvents.on("invoice.settled", ({ organizationId }) => {
    enqueue({ organizationId, reason: "settled" });
  });

  invoiceEvents.on("invoices.overdue", ({ organizationId }) => {
    enqueue({ organizationId, reason: "overdue" });
  });
}
