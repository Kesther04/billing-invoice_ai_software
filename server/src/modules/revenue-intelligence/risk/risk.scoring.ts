// server/src/modules/revenue-intelligence/risk/risk.scoring.ts
//
// Pure scoring model — no Prisma, Redis or env imports, so it can be unit
// tested (risk.scoring.test.ts) and reasoned about in isolation.
//
// How a client is scored
// ──────────────────────
// 1. Four inputs are measured from the client's sent (non-draft,
//    non-cancelled) invoices and normalised to 0 (safest) – 1 (riskiest):
//      • payment speed       — average days paid after the due date
//      • reminder frequency  — reminders sent per invoice
//      • outstanding balance — unpaid share of billed value, weighted
//                              toward the part that's already past due
//      • reliability history — share of due invoices paid late or still
//                              overdue, smoothed toward a prior
// 2. The probability of the NEXT invoice being paid late starts from the
//    reliability history (a Beta-smoothed late rate, so it is itself a
//    probability) and is nudged up or down on the log-odds scale by the
//    other three inputs.
// 3. riskScore is that probability × 100; the Low/Medium/High label is a
//    threshold on it, so the label and the "67% chance" text can never
//    disagree with each other.
//
// The coefficients are hand-set, not fitted — the estimate is a heuristic
// ranked on sensible behaviour (see the seed-data test), not a calibrated
// statistical model. Re-fit them once there's enough real payment history.

import type { RiskInvoiceInput, RiskInputs, RiskLevel, ClientRiskScore } from "./risk.types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Paying within this long after the due date still counts as on time —
 *  absorbs timezone / same-day-payment noise on a midnight dueDate. */
const LATE_GRACE_DAYS = 1;

/** Days late at which payment speed is "as bad as it gets" (score 1). */
const SPEED_SATURATION_DAYS = 30;

/** Reminders per invoice at which reminder frequency saturates (score 1). */
const REMINDER_SATURATION = 3;

/** Beta prior for the reliability history: a client with no due invoices
 *  yet is assumed late PRIOR_LATE_RATE of the time, and that assumption
 *  carries the weight of PRIOR_WEIGHT invoices. */
const PRIOR_LATE_RATE = 0.3;
const PRIOR_WEIGHT = 2;

/** Log-odds nudges applied on top of the reliability history. Each input
 *  is centred so a "typical" value neither raises nor lowers the estimate. */
const COEFFICIENTS = {
  paymentSpeed:       { weight: 2.0, centre: 0.2 },
  reminderFrequency:  { weight: 1.0, centre: 0.2 },
  outstandingBalance: { weight: 2.0, centre: 0.3 },
} as const;

const PROBABILITY_FLOOR = 0.02;
const PROBABILITY_CEILING = 0.97;

export const RISK_THRESHOLDS = { high: 0.6, medium: 0.3 } as const;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const round2 = (n: number) => Math.round(n * 100) / 100;

export function levelFor(probability: number): RiskLevel {
  if (probability >= RISK_THRESHOLDS.high) return "high";
  if (probability >= RISK_THRESHOLDS.medium) return "medium";
  return "low";
}

export function probabilityLabel(probability: number): string {
  return `${Math.round(probability * 100)}% chance of late payment`;
}

export type ScoredClient = Omit<ClientRiskScore, "clientId" | "clientName" | "clientEmail" | "currency">;

export function scoreClientInvoices(invoices: RiskInvoiceInput[], now: Date = new Date()): ScoredClient {
  // Drafts were never sent and cancelled invoices were never owed — neither
  // says anything about how this client pays.
  const considered = invoices.filter((i) => i.status !== "draft" && i.status !== "cancelled");

  let outstandingAmount = 0;
  let overdueAmount = 0;
  let overdueInvoiceCount = 0;
  let lateCount = 0;
  let dueCount = 0;
  let daysLateTotal = 0;
  let totalReminders = 0;
  let outstandingRatioSum = 0;
  let overdueRatioSum = 0;

  for (const inv of considered) {
    const isPaid = inv.status === "paid" || inv.balanceDue <= 0;
    const isPastDue = inv.dueDate.getTime() < now.getTime();
    const share = inv.total > 0 ? clamp(inv.balanceDue / inv.total, 0, 1) : 0;

    totalReminders += inv.remindersSent;

    if (!isPaid) {
      outstandingAmount += inv.balanceDue;
      outstandingRatioSum += share;
      if (isPastDue) {
        overdueAmount += inv.balanceDue;
        overdueInvoiceCount += 1;
        overdueRatioSum += share;
      }
    }

    // Reliability + speed only look at invoices whose outcome is known:
    // paid (on time or not), or open and already past due.
    if (isPaid) {
      dueCount += 1;
      const settled = inv.settledAt ?? inv.dueDate; // no timestamp → assume on time
      const daysLate = Math.max(0, (settled.getTime() - inv.dueDate.getTime()) / DAY_MS);
      if (daysLate > LATE_GRACE_DAYS) {
        lateCount += 1;
        daysLateTotal += daysLate;
      }
    } else if (isPastDue) {
      dueCount += 1;
      lateCount += 1;
      daysLateTotal += (now.getTime() - inv.dueDate.getTime()) / DAY_MS;
    }
  }

  const n = considered.length;

  // ── The four inputs ────────────────────────────────────────────────────
  const avgDaysLate = dueCount > 0 ? daysLateTotal / dueCount : 0;
  const speedScore = clamp(avgDaysLate / SPEED_SATURATION_DAYS, 0, 1);

  const remindersPerInvoice = n > 0 ? totalReminders / n : 0;
  const reminderScore = clamp(remindersPerInvoice / REMINDER_SATURATION, 0, 1);

  const outstandingRatio = n > 0 ? outstandingRatioSum / n : 0;
  const overdueRatio = n > 0 ? overdueRatioSum / n : 0;
  // Money that's merely not-yet-due is far less worrying than money that's late.
  const outstandingScore = clamp(0.4 * outstandingRatio + 0.6 * overdueRatio, 0, 1);

  const smoothedLateRate = (lateCount + PRIOR_LATE_RATE * PRIOR_WEIGHT) / (dueCount + PRIOR_WEIGHT);

  const inputs: RiskInputs = {
    paymentSpeed:       { avgDaysLate: round2(avgDaysLate), score: round2(speedScore) },
    reminderFrequency:  { remindersPerInvoice: round2(remindersPerInvoice), totalReminders, score: round2(reminderScore) },
    outstandingBalance: { outstandingRatio: round2(outstandingRatio), overdueRatio: round2(overdueRatio), score: round2(outstandingScore) },
    reliability:        { lateCount, dueCount, smoothedLateRate: round2(smoothedLateRate), score: round2(smoothedLateRate) },
  };

  // ── Combine on the log-odds scale ───────────────────────────────────────
  const nudges = {
    paymentSpeed:       COEFFICIENTS.paymentSpeed.weight       * (speedScore       - COEFFICIENTS.paymentSpeed.centre),
    reminderFrequency:  COEFFICIENTS.reminderFrequency.weight  * (reminderScore    - COEFFICIENTS.reminderFrequency.centre),
    outstandingBalance: COEFFICIENTS.outstandingBalance.weight * (outstandingScore - COEFFICIENTS.outstandingBalance.centre),
  };
  const logOdds = logit(smoothedLateRate) + nudges.paymentSpeed + nudges.reminderFrequency + nudges.outstandingBalance;
  const lateProbability = round2(clamp(sigmoid(logOdds), PROBABILITY_FLOOR, PROBABILITY_CEILING));

  const confidence: ClientRiskScore["confidence"] = dueCount >= 6 ? "high" : dueCount >= 3 ? "medium" : "low";

  return {
    riskScore: Math.round(lateProbability * 100),
    riskLevel: levelFor(lateProbability),
    lateProbability,
    probabilityLabel: probabilityLabel(lateProbability),
    confidence,
    inputs,
    factors: buildFactors({ lateCount, dueCount, avgDaysLate, overdueInvoiceCount, remindersPerInvoice, confidence }),
    outstandingAmount: round2(outstandingAmount),
    overdueAmount: round2(overdueAmount),
    invoiceCount: n,
    overdueInvoiceCount,
    lateRatio: dueCount > 0 ? round2(lateCount / dueCount) : 0,
  };
}

function buildFactors(f: {
  lateCount: number;
  dueCount: number;
  avgDaysLate: number;
  overdueInvoiceCount: number;
  remindersPerInvoice: number;
  confidence: ClientRiskScore["confidence"];
}): string[] {
  const factors: string[] = [];
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

  if (f.overdueInvoiceCount > 0) {
    factors.push(`${plural(f.overdueInvoiceCount, "invoice")} currently overdue`);
  }
  if (f.lateCount > 0) {
    factors.push(`${f.lateCount} of ${f.dueCount} due invoices paid late or still unpaid`);
  }
  if (f.avgDaysLate >= 1) {
    factors.push(`Pays ${Math.round(f.avgDaysLate)} days after the due date on average`);
  }
  if (f.remindersPerInvoice >= 1) {
    factors.push(`Needs ${f.remindersPerInvoice.toFixed(1)} reminders per invoice`);
  }
  if (factors.length === 0 && f.dueCount > 0) {
    factors.push("Consistently pays on time");
  }
  if (f.confidence === "low") {
    factors.push("Limited payment history, so treat this as a rough estimate");
  }
  return factors;
}
