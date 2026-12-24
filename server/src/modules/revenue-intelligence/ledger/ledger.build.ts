// server/src/modules/revenue-intelligence/ledger/ledger.build.ts
//
// Pure: raw database rows in, normalised Ledger out. No Prisma imports, so
// tests can build a ledger from plain objects.

import { convertAmount, roundMoney } from "../../../shared/utils/currency";
import { computeInvoiceTotals } from "../../billing/invoices/invoice.calculations";
import type { CashFlowSettingsInput, Ledger, LedgerInvoice, LedgerPayment, LedgerSchedule } from "./ledger.types";

export interface RawInvoiceRow {
  id:            string;
  invoiceNumber: string;
  clientId:      string | null;
  clientName:    string | null;  // Client.name when linked
  toParty:       unknown;        // fallback name source for unlinked invoices
  status:        string;
  currency:      string;
  total:         number;
  amountPaid:    number;
  balanceDue:    number;
  issueDate:     Date;
  dueDate:       Date;
  updatedAt:     Date;
  payments:      { amount: number; paidAt: Date }[];  // confirmed (status=paid) only
}

export interface RawScheduleRow {
  id:               string;
  clientId:         string | null;
  clientName:       string | null;
  nextRunDate:      Date;
  frequency:        LedgerSchedule["frequency"];
  interval:         number;
  dayOfMonth:       number | null;
  endDate:          Date | null;
  maxOccurrences:   number | null;
  occurrencesCount: number;
  template:         unknown;
}

const EXCLUDED_STATUSES = new Set(["draft", "cancelled"]);

/** The currency most of the money is billed in, so a Lagos freelancer who
 *  bills mostly in naira sees naira, with the odd USD invoice converted. */
export function pickReportingCurrency(rows: Pick<RawInvoiceRow, "currency" | "total" | "status">[], fallback = "USD"): string {
  const byCurrency = new Map<string, number>();
  for (const r of rows) {
    if (EXCLUDED_STATUSES.has(r.status)) continue;
    // Compare in USD so 1,000 NGN doesn't outweigh 500 USD.
    byCurrency.set(r.currency, (byCurrency.get(r.currency) ?? 0) + convertAmount(r.total, r.currency, "USD"));
  }
  let best = fallback;
  let bestValue = -1;
  for (const [currency, value] of byCurrency) {
    if (value > bestValue) { best = currency; bestValue = value; }
  }
  return best;
}

function partyName(toParty: unknown): string | undefined {
  const p = (toParty ?? {}) as { name?: string; company?: string; email?: string };
  return p.name || p.company || p.email || undefined;
}

export function buildLedger(params: {
  organizationId: string;
  invoices: RawInvoiceRow[];
  schedules: RawScheduleRow[];
  settings: CashFlowSettingsInput | null;
  asOf?: Date;
}): Ledger {
  const asOf = params.asOf ?? new Date();
  const reportingCurrency = params.settings?.currency ?? pickReportingCurrency(params.invoices);
  const currencies = new Set<string>();

  const invoices: LedgerInvoice[] = [];
  for (const row of params.invoices) {
    if (EXCLUDED_STATUSES.has(row.status)) continue;
    currencies.add(row.currency);
    const fx = (n: number) => roundMoney(convertAmount(n, row.currency, reportingCurrency));

    const total = fx(row.total);
    const isPaid = row.status === "paid";
    // A paid invoice owes nothing, even if an older row still carries a
    // stale balance from before manual "mark paid" settled it.
    const amountPaid = isPaid ? total : Math.min(total, fx(row.amountPaid));
    const balanceDue = isPaid ? 0 : Math.max(0, roundMoney(total - amountPaid));

    const payments: LedgerPayment[] = row.payments
      .map((p) => ({ amount: fx(p.amount), paidAt: p.paidAt, estimated: false }))
      .sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());

    // Money recorded on the invoice but with no Payment row behind it
    // (marked paid by hand): date it at the invoice's last update.
    const recorded = roundMoney(payments.reduce((s, p) => s + p.amount, 0));
    const unrecorded = roundMoney(amountPaid - recorded);
    if (unrecorded > 0.005) {
      payments.push({ amount: unrecorded, paidAt: row.updatedAt, estimated: true });
      payments.sort((a, b) => a.paidAt.getTime() - b.paidAt.getTime());
    }

    invoices.push({
      id: row.id,
      invoiceNumber: row.invoiceNumber,
      clientId: row.clientId,
      clientName: row.clientName ?? partyName(row.toParty) ?? "Unknown client",
      status: row.status,
      currency: row.currency,
      total,
      amountPaid,
      balanceDue,
      issueDate: row.issueDate,
      dueDate: row.dueDate,
      payments,
    });
  }

  const schedules: LedgerSchedule[] = params.schedules.map((s) => {
    const t = (s.template ?? {}) as {
      lineItems?: { quantity: number; unitPrice: number }[];
      taxRate?: number;
      discountAmount?: number;
      currency?: string;
      dueInDays?: number;
      to?: unknown;
    };
    const currency = t.currency ?? reportingCurrency;
    currencies.add(currency);
    const { total } = computeInvoiceTotals((t.lineItems ?? []) as any, t.taxRate ?? 0, t.discountAmount ?? 0);
    return {
      id: s.id,
      clientId: s.clientId,
      clientName: s.clientName ?? partyName(t.to) ?? "Unknown client",
      nextRunDate: s.nextRunDate,
      frequency: s.frequency,
      interval: s.interval,
      dayOfMonth: s.dayOfMonth,
      endDate: s.endDate,
      maxOccurrences: s.maxOccurrences,
      occurrencesCount: s.occurrencesCount,
      total: roundMoney(convertAmount(total, currency, reportingCurrency)),
      dueInDays: t.dueInDays ?? 14,
    };
  });

  return {
    organizationId: params.organizationId,
    reportingCurrency,
    asOf,
    invoices,
    schedules,
    currencies: Array.from(currencies),
    // Settings amounts are entered in settings.currency, which is the
    // reporting currency whenever settings exist, so they need no conversion.
    settings: params.settings,
  };
}
