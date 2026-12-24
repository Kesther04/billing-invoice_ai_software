// server/src/modules/revenue-intelligence/ledger/ledger.seed.ts
//
// Builds a Ledger from the risk-scoring seed profiles (risk.seed.ts), so the
// cash-flow tests run on the same six clients as the risk tests. A partial
// payment on an unpaid invoice is dated on that invoice's due date.

import { SEED_CLIENT_PROFILES, resolveSeedInvoice } from "../risk/risk.seed";
import { buildLedger, type RawInvoiceRow, type RawScheduleRow } from "./ledger.build";
import type { CashFlowSettingsInput, Ledger } from "./ledger.types";

export function seedInvoiceRows(now: Date): RawInvoiceRow[] {
  const rows: RawInvoiceRow[] = [];
  for (const profile of SEED_CLIENT_PROFILES) {
    profile.invoices.forEach((seed, i) => {
      const inv = resolveSeedInvoice(seed, now);
      const payments = inv.paidAt
        ? [{ amount: inv.total, paidAt: inv.paidAt }]
        : inv.amountPaid > 0
          ? [{ amount: inv.amountPaid, paidAt: inv.dueDate }]
          : [];
      rows.push({
        id: `${profile.key}-${i + 1}`,
        invoiceNumber: `INV-${profile.key.toUpperCase()}-${i + 1}`,
        clientId: `client-${profile.key}`,
        clientName: profile.name,
        toParty: { name: profile.name, email: profile.email },
        status: inv.status,
        currency: "USD",
        total: inv.total,
        amountPaid: inv.amountPaid,
        balanceDue: inv.balanceDue,
        issueDate: inv.issueDate,
        dueDate: inv.dueDate,
        updatedAt: inv.paidAt ?? inv.issueDate,
        payments,
      });
    });
  }
  return rows;
}

export function buildSeedLedger(
  now: Date,
  options: { settings?: CashFlowSettingsInput | null; schedules?: RawScheduleRow[]; extraInvoices?: RawInvoiceRow[] } = {}
): Ledger {
  return buildLedger({
    organizationId: "seed-org",
    invoices: [...seedInvoiceRows(now), ...(options.extraInvoices ?? [])],
    schedules: options.schedules ?? [],
    settings: options.settings ?? null,
    asOf: now,
  });
}
