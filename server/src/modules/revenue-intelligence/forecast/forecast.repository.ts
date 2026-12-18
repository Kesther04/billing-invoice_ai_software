// server/src/modules/revenue-intelligence/forecast/forecast.repository.ts
import prisma from "../../../config/prisma";

export async function listOrganizationIds(): Promise<string[]> {
  const orgs = await prisma.organization.findMany({ select: { id: true } });
  return orgs.map((o) => o.id);
}

export interface ActiveRecurringRow {
  organizationId:   string;
  nextRunDate:      Date;
  frequency:        "weekly" | "monthly" | "quarterly" | "yearly";
  interval:         number;
  dayOfMonth:       number | null;
  endDate:          Date | null;
  maxOccurrences:   number | null;
  occurrencesCount: number;
  template:         unknown;
}

export async function getActiveRecurringInvoices(organizationId: string): Promise<ActiveRecurringRow[]> {
  const rows = await prisma.recurringInvoice.findMany({ where: { organizationId, status: "active" } });
  return rows as unknown as ActiveRecurringRow[];
}

export async function getPendingBalanceDueWithin(organizationId: string, days: number): Promise<{ balanceDue: number; currency: string }[]> {
  const until = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return prisma.invoice.findMany({
    where: {
      organizationId,
      status:  { in: ["pending", "viewed", "partially_paid"] } as any,
      dueDate: { lte: until },
    },
    select: { balanceDue: true, currency: true },
  });
}

/** Sum of paid invoices per calendar month over the trailing window — the
 *  organic (non-recurring) baseline the forecast extrapolates from. Uses
 *  updatedAt as a payment-date proxy, same caveat as analytics.repository
 *  and risk.repository. */
export async function getTrailingMonthlyPaidTotals(organizationId: string, months: number): Promise<{ total: number; currency: string }[]> {
  const since = new Date();
  since.setMonth(since.getMonth() - months);

  const paid = await prisma.invoice.findMany({
    where: { organizationId, status: "paid", updatedAt: { gte: since } },
    select: { total: true, updatedAt: true, currency: true },
  });

  const byMonth = new Map<string, { total: number; currency: string }>();
  for (const inv of paid) {
    const key = `${inv.updatedAt.getFullYear()}-${inv.updatedAt.getMonth()}`;
    const bucket = byMonth.get(key) ?? { total: 0, currency: inv.currency };
    bucket.total += inv.total;
    byMonth.set(key, bucket);
  }
  return Array.from(byMonth.values());
}