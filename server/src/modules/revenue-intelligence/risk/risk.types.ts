// server/src/modules/revenue-intelligence/risk/risk.types.ts

export type RiskLevel = "low" | "medium" | "high";

/** One invoice, reduced to exactly what the scoring model reads. Built by
 *  risk.repository from Invoice + its confirmed Payments + its ReminderLogs,
 *  so risk.scoring stays a pure function with no Prisma/env imports. */
export interface RiskInvoiceInput {
  status:        string;        // InvoiceStatus
  total:         number;
  balanceDue:    number;
  dueDate:       Date;
  /** When the invoice was fully settled: latest confirmed Payment.paidAt,
   *  falling back to updatedAt for invoices marked paid by hand (no Payment
   *  row). null while the invoice is still open. */
  settledAt:     Date | null;
  /** Reminder emails actually sent for this invoice (ReminderLog status=sent). */
  remindersSent: number;
}

/**
 * The four inputs the score is built from, each normalised to 0 (safest)
 * – 1 (riskiest) so they can be weighted against each other, plus the raw
 * figure each was derived from so the UI can explain itself.
 */
export interface RiskInputs {
  /** Payment speed — average days paid after the due date (early/on-time
   *  counts as 0), including days-overdue-so-far on still-open invoices. */
  paymentSpeed:      { avgDaysLate: number; score: number };
  /** Reminder frequency — sent reminders per invoice. */
  reminderFrequency: { remindersPerInvoice: number; totalReminders: number; score: number };
  /** Outstanding balance — share of billed value still unpaid, and of that,
   *  how much is already past due. */
  outstandingBalance: { outstandingRatio: number; overdueRatio: number; score: number };
  /** Reliability history — share of due invoices paid late or still overdue,
   *  smoothed toward a prior so one invoice can't swing a client to 0% / 100%. */
  reliability:       { lateCount: number; dueCount: number; smoothedLateRate: number; score: number };
}

export interface ClientRiskScore {
  clientId:            string;
  clientName:          string;
  clientEmail:         string | null;
  currency:            string;
  riskScore:           number;   // 0 (safest) – 100 (riskiest)
  riskLevel:           RiskLevel;
  /** 0–1 estimate that this client's NEXT invoice is paid late. */
  lateProbability:     number;
  /** e.g. "67% chance of late payment" — ready to render. */
  probabilityLabel:    string;
  /** "low" when the client has fewer than 3 invoices that have come due —
   *  the score then leans mostly on the prior and should be read loosely. */
  confidence:          "low" | "medium" | "high";
  inputs:              RiskInputs;
  /** Short human-readable reasons, worst first — shown on the card/alert. */
  factors:             string[];

  // ── Kept for existing consumers (reminder.service / reminder.ai) ─────────
  outstandingAmount:   number;
  overdueAmount:       number;
  invoiceCount:        number;
  overdueInvoiceCount: number;
  lateRatio:           number;   // 0–1, raw (unsmoothed) late share of due invoices
}

export interface OrganizationRiskSnapshot {
  organizationId: string;
  computedAt:     string;
  clients:        ClientRiskScore[];
}

export interface RiskScoringJobData {
  organizationId: string;
  reason:         "payment" | "partial_payment" | "settled" | "overdue" | "manual";
}
