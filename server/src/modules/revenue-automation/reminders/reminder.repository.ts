// server/src/modules/revenue-automation/reminders/reminder.repository.ts
import prisma from "../../../config/prisma";
import type { ReminderEligibleInvoice } from "./reminder.types";

const UNPAID_STATUSES = ["pending", "viewed", "partially_paid", "overdue"];

function toEligibleInvoice(row: {
  id: string;
  organizationId: string;
  invoiceNumber: string;
  status: string;
  dueDate: Date;
  balanceDue: number;
  total: number;
  currency: string;
  fromParty: unknown;
  toParty: unknown;
  publicToken: string | null;
  paymentLink: string | null;
}): ReminderEligibleInvoice {
  const toParty = row.toParty as { name?: string; email?: string } | null;
  const fromParty = row.fromParty as { name?: string; company?: string } | null;

  return {
    id:             row.id,
    organizationId: row.organizationId,
    invoiceNumber:  row.invoiceNumber,
    status:         row.status,
    dueDate:        row.dueDate,
    balanceDue:     row.balanceDue,
    total:          row.total,
    currency:       row.currency,
    clientEmail:    toParty?.email,
    clientName:     toParty?.name,
    fromName:       fromParty?.name ?? fromParty?.company,
    publicToken:    row.publicToken ?? undefined,
    paymentLink:    row.paymentLink ?? undefined,
  };
}

/** Single-invoice lookup for a scheduled "send" job — always re-read fresh
 *  rather than trust the job's payload, since a payment can land any time
 *  between scheduling and the delay elapsing. */
export async function getInvoiceForReminder(invoiceId: string): Promise<ReminderEligibleInvoice | null> {
  const row = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  return row ? toEligibleInvoice(row) : null;
}

/** Every invoice, across every organization, that currently owes money —
 *  the missed-reminder sweep filters this down to whichever rule offsets
 *  are actually due right now and don't already have a scheduled job. */
export async function findReminderCandidates(): Promise<ReminderEligibleInvoice[]> {
  const rows = await prisma.invoice.findMany({
    where: {
      status:     { in: UNPAID_STATUSES } as any,
      balanceDue: { gt: 0 },
    },
  });
  return rows.map(toEligibleInvoice);
}