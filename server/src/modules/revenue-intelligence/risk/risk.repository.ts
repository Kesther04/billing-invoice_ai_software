// server/src/modules/revenue-intelligence/risk/risk.repository.ts
import prisma from "../../../config/prisma";
import type { RiskInvoiceInput } from "./risk.types";

export interface ClientRiskRow extends RiskInvoiceInput {
  clientId: string;
  client:   { id: string; name: string; email: string | null };
  currency: string;
}

export async function listOrganizationIds(): Promise<string[]> {
  const orgs = await prisma.organization.findMany({ select: { id: true } });
  return orgs.map((o) => o.id);
}

/**
 * Every client-linked invoice for an organization, flattened to the shape
 * risk.scoring reads. settledAt prefers the real confirmed-payment
 * timestamp (Payment.paidAt) and only falls back to invoice.updatedAt for
 * invoices marked paid by hand, which have no Payment row. updatedAt alone
 * is unreliable: any later edit to a paid invoice moves it.
 */
export async function getRiskRowsForOrganization(organizationId: string): Promise<ClientRiskRow[]> {
  const invoices = await prisma.invoice.findMany({
    where: { organizationId, clientId: { not: null } },
    select: {
      clientId:   true,
      status:     true,
      total:      true,
      balanceDue: true,
      dueDate:    true,
      updatedAt:  true,
      currency:   true,
      client:     { select: { id: true, name: true, email: true } },
      payments: {
        where:   { status: "paid", paidAt: { not: null } },
        select:  { paidAt: true },
        orderBy: { paidAt: "desc" },
        take:    1,
      },
      _count: { select: { reminderLogs: { where: { status: "sent" } } } },
    },
  });

  const rows: ClientRiskRow[] = [];
  for (const inv of invoices) {
    if (!inv.clientId || !inv.client) continue;
    const isPaid = inv.status === "paid";
    rows.push({
      clientId:      inv.clientId,
      client:        inv.client,
      currency:      inv.currency,
      status:        inv.status,
      total:         inv.total,
      balanceDue:    inv.balanceDue,
      dueDate:       inv.dueDate,
      settledAt:     isPaid ? (inv.payments[0]?.paidAt ?? inv.updatedAt) : null,
      remindersSent: inv._count.reminderLogs,
    });
  }
  return rows;
}
