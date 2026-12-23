// server/src/modules/revenue-intelligence/risk/risk.seed.ts
//
// Seed payer profiles for client risk scoring. One definition feeds both:
//   • risk.scoring.test.ts  — checks slow payers really score higher
//   • prisma/seed-risk.ts   — writes the same clients into a demo org so
//                             the risk page / alerts can be seen end to end
// Dates are relative to `now` so the data never goes stale.

import type { RiskInvoiceInput } from "./risk.types";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SeedInvoice {
  total:         number;
  /** Due date, in days relative to now (negative = in the past). */
  dueInDays:     number;
  /** Days after the due date it was paid (negative = early). null = unpaid. */
  paidAfterDays: number | null;
  /** For unpaid invoices: how much has been paid so far. */
  amountPaid?:   number;
  remindersSent: number;
}

export interface SeedClientProfile {
  key:      "reliable" | "occasional" | "patchy" | "slow" | "chronic" | "new";
  name:     string;
  email:    string;
  company:  string;
  invoices: SeedInvoice[];
}

export const SEED_CLIENT_PROFILES: SeedClientProfile[] = [
  {
    // Always pays on or before the due date, never needs chasing.
    key: "reliable", name: "Adaeze Okafor", email: "adaeze@brightpath.example", company: "BrightPath Studio",
    invoices: [
      { total: 1200, dueInDays: -170, paidAfterDays: -3, remindersSent: 0 },
      { total: 1200, dueInDays: -140, paidAfterDays: -1, remindersSent: 0 },
      { total: 1500, dueInDays: -110, paidAfterDays: 0,  remindersSent: 0 },
      { total: 1500, dueInDays: -80,  paidAfterDays: -2, remindersSent: 0 },
      { total: 1800, dueInDays: -50,  paidAfterDays: 0,  remindersSent: 0 },
      { total: 1800, dueInDays: -20,  paidAfterDays: -4, remindersSent: 0 },
      { total: 2000, dueInDays: 10,   paidAfterDays: null, remindersSent: 0 }, // not due yet
    ],
  },
  {
    // Usually on time, a couple of short slips.
    key: "occasional", name: "Tomiwa Bello", email: "tomiwa@northwind.example", company: "Northwind Logistics",
    invoices: [
      { total: 900,  dueInDays: -170, paidAfterDays: 0,  remindersSent: 0 },
      { total: 900,  dueInDays: -140, paidAfterDays: 4,  remindersSent: 1 },
      { total: 1100, dueInDays: -110, paidAfterDays: -1, remindersSent: 0 },
      { total: 1100, dueInDays: -80,  paidAfterDays: 6,  remindersSent: 1 },
      { total: 1300, dueInDays: -50,  paidAfterDays: 0,  remindersSent: 0 },
      { total: 1300, dueInDays: -20,  paidAfterDays: 1,  remindersSent: 0 }, // within grace
    ],
  },
  {
    // Late about half the time, by a week or so, usually after one nudge.
    key: "patchy", name: "Ngozi Umeh", email: "ngozi@umehdesigns.example", company: "Umeh Designs",
    invoices: [
      { total: 1500, dueInDays: -170, paidAfterDays: 9,  remindersSent: 1 },
      { total: 1500, dueInDays: -140, paidAfterDays: 0,  remindersSent: 0 },
      { total: 1500, dueInDays: -110, paidAfterDays: 7,  remindersSent: 1 },
      { total: 1700, dueInDays: -80,  paidAfterDays: -1, remindersSent: 0 },
      { total: 1700, dueInDays: -50,  paidAfterDays: 12, remindersSent: 2 },
      { total: 1700, dueInDays: -20,  paidAfterDays: 0,  remindersSent: 1 },
    ],
  },
  {
    // Pays most invoices weeks late, one still open past due.
    key: "slow", name: "Chidi Nwosu", email: "chidi@lagosretail.example", company: "Lagos Retail Co",
    invoices: [
      { total: 2500, dueInDays: -170, paidAfterDays: 18, remindersSent: 2 },
      { total: 2500, dueInDays: -140, paidAfterDays: 25, remindersSent: 3 },
      { total: 2500, dueInDays: -110, paidAfterDays: 3,  remindersSent: 1 },
      { total: 3000, dueInDays: -80,  paidAfterDays: 21, remindersSent: 2 },
      { total: 3000, dueInDays: -50,  paidAfterDays: 14, remindersSent: 2 },
      { total: 3000, dueInDays: -12,  paidAfterDays: null, amountPaid: 1000, remindersSent: 2 },
    ],
  },
  {
    // Chronically late, several invoices still unpaid well past due.
    key: "chronic", name: "Kelechi Eze", email: "kelechi@ezeventures.example", company: "Eze Ventures",
    invoices: [
      { total: 4000, dueInDays: -170, paidAfterDays: 45, remindersSent: 4 },
      { total: 4000, dueInDays: -140, paidAfterDays: 38, remindersSent: 4 },
      { total: 4000, dueInDays: -110, paidAfterDays: null, remindersSent: 4 },
      { total: 4500, dueInDays: -80,  paidAfterDays: null, amountPaid: 500, remindersSent: 4 },
      { total: 4500, dueInDays: -40,  paidAfterDays: null, remindersSent: 3 },
    ],
  },
  {
    // Brand new: one invoice sent, not due yet. No history to judge.
    key: "new", name: "Funmi Adeyemi", email: "funmi@freshleaf.example", company: "FreshLeaf Foods",
    invoices: [
      { total: 1600, dueInDays: 14, paidAfterDays: null, remindersSent: 0 },
    ],
  },
];

export interface ResolvedSeedInvoice extends RiskInvoiceInput {
  issueDate:  Date;
  amountPaid: number;
  paidAt:     Date | null;
}

/** Turns a seed invoice into concrete dates/amounts/status as of `now`. */
export function resolveSeedInvoice(inv: SeedInvoice, now: Date = new Date()): ResolvedSeedInvoice {
  const dueDate = new Date(now.getTime() + inv.dueInDays * DAY_MS);
  const issueDate = new Date(dueDate.getTime() - 30 * DAY_MS);
  const paidAt = inv.paidAfterDays === null ? null : new Date(dueDate.getTime() + inv.paidAfterDays * DAY_MS);

  const amountPaid = paidAt ? inv.total : (inv.amountPaid ?? 0);
  const balanceDue = Math.max(0, inv.total - amountPaid);
  const isPastDue = dueDate.getTime() < now.getTime();

  const status = paidAt
    ? "paid"
    : isPastDue
      ? "overdue"
      : amountPaid > 0 ? "partially_paid" : "pending";

  return {
    status,
    total: inv.total,
    balanceDue,
    amountPaid,
    dueDate,
    issueDate,
    paidAt,
    settledAt: paidAt,
    remindersSent: inv.remindersSent,
  };
}
