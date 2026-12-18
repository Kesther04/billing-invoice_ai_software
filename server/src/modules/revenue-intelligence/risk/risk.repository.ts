// server/src/modules/revenue-intelligence/risk/risk.repository.ts
import prisma from "../../../config/prisma";

export interface ClientInvoiceRow {
  clientId:  string | null;
  total:     number;
  balanceDue: number;
  status:    string;
  dueDate:   Date;
  updatedAt: Date;
  currency:  string;
  client:    { id: string; name: string } | null;
}

export async function listOrganizationIds(): Promise<string[]> {
  const orgs = await prisma.organization.findMany({ select: { id: true } });
  return orgs.map((o) => o.id);
}

export async function getInvoicesWithClientsForOrganization(organizationId: string): Promise<ClientInvoiceRow[]> {
  return prisma.invoice.findMany({
    where: { organizationId, clientId: { not: null } },
    select: {
      clientId:   true,
      total:      true,
      balanceDue: true,
      status:     true,
      dueDate:    true,
      updatedAt:  true,
      currency:   true,
      client:     { select: { id: true, name: true } },
    },
  });
}