// src/modules/search/search.repository.ts
import prisma from "../../config/prisma";
import { resolveStatus } from "../billing/invoices/invoice.status";

const LIMIT = 6;

/** The top bar's search. Selects only what a result row shows: invoices can
 *  carry a logo of over 1 MB, far too heavy to send on every keystroke. */
export async function search(organizationId: string, q: string) {
  const contains = { contains: q, mode: "insensitive" as const };
  // The recipient is a snapshot stored as JSON, not a linked row.
  const recipient = (field: string) => ({
    toParty: { path: [field], string_contains: q, mode: "insensitive" as const },
  });

  const [invoices, clients] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        organizationId,
        OR: [{ invoiceNumber: contains }, recipient("name"), recipient("company"), recipient("email")],
      },
      select: { id: true, invoiceNumber: true, status: true, dueDate: true, toParty: true, total: true, currency: true },
      orderBy: { createdAt: "desc" },
      take: LIMIT + 1,
    }),
    prisma.client.findMany({
      where: { organizationId, OR: [{ name: contains }, { email: contains }, { company: contains }] },
      select: { id: true, name: true, email: true, company: true },
      orderBy: { createdAt: "desc" },
      take: LIMIT + 1,
    }),
  ]);

  return {
    invoices: invoices.slice(0, LIMIT).map(({ toParty, dueDate, status, ...invoice }) => {
      const to = (toParty ?? {}) as { name?: string; company?: string };
      return { ...invoice, status: resolveStatus(status, dueDate), clientName: to.name || to.company || "" };
    }),
    clients: clients.slice(0, LIMIT),
    hasMore: invoices.length > LIMIT || clients.length > LIMIT,
  };
}
