// server/src/modules/revenue-intelligence/ledger/ledger.repository.ts
import prisma from "../../../config/prisma";
import { logger } from "../../../shared/utils/logger";
import { buildLedger, type RawInvoiceRow, type RawScheduleRow } from "./ledger.build";
import type { CashFlowSettingsInput, Ledger } from "./ledger.types";

export async function listOrganizationIds(): Promise<string[]> {
  const orgs = await prisma.organization.findMany({ select: { id: true } });
  return orgs.map((o) => o.id);
}

export async function getCashFlowSettings(organizationId: string): Promise<CashFlowSettingsInput | null> {
  let s;
  try {
    s = await prisma.cashFlowSettings.findUnique({ where: { organizationId } });
  } catch (err) {
    // P2021 = table missing (cash_flow_settings migration not applied yet).
    // Degrade to "not configured" instead of failing the whole dashboard.
    if ((err as { code?: string })?.code === "P2021") {
      logger.error("[ledger] CashFlowSettings table missing: run `npx prisma migrate dev` in server/");
      return null;
    }
    throw err;
  }
  if (!s) return null;
  return {
    currency: s.currency,
    currentBalance: s.currentBalance,
    balanceAsOf: s.balanceAsOf,
    monthlyExpenses: s.monthlyExpenses,
    expenseDayOfMonth: s.expenseDayOfMonth,
    minimumBuffer: s.minimumBuffer,
  };
}

export async function upsertCashFlowSettings(organizationId: string, data: CashFlowSettingsInput): Promise<CashFlowSettingsInput> {
  await prisma.cashFlowSettings.upsert({
    where: { organizationId },
    create: { organizationId, ...data },
    update: data,
  });
  return (await getCashFlowSettings(organizationId))!;
}

/** Loads everything the ledger needs in three queries. */
export async function loadLedger(organizationId: string, asOf: Date = new Date()): Promise<Ledger> {
  const [invoices, schedules, settings] = await Promise.all([
    prisma.invoice.findMany({
      where: { organizationId, status: { notIn: ["draft", "cancelled"] } },
      select: {
        id: true, invoiceNumber: true, clientId: true, toParty: true, status: true, currency: true,
        total: true, amountPaid: true, balanceDue: true, issueDate: true, dueDate: true, updatedAt: true,
        client: { select: { name: true } },
        payments: {
          where: { status: "paid", paidAt: { not: null } },
          select: { amount: true, paidAt: true },
        },
      },
    }),
    prisma.recurringInvoice.findMany({
      where: { organizationId, status: "active" },
      select: {
        id: true, clientId: true, nextRunDate: true, frequency: true, interval: true, dayOfMonth: true,
        endDate: true, maxOccurrences: true, occurrencesCount: true, template: true,
        client: { select: { name: true } },
      },
    }),
    getCashFlowSettings(organizationId),
  ]);

  const rawInvoices: RawInvoiceRow[] = invoices.map((i) => ({
    ...i,
    clientName: i.client?.name ?? null,
    payments: i.payments.map((p) => ({ amount: p.amount, paidAt: p.paidAt as Date })),
  }));
  const rawSchedules: RawScheduleRow[] = schedules.map((s) => ({
    ...s,
    frequency: s.frequency as RawScheduleRow["frequency"],
    clientName: s.client?.name ?? null,
  }));

  return buildLedger({ organizationId, invoices: rawInvoices, schedules: rawSchedules, settings, asOf });
}
