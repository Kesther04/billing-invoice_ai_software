// server/src/modules/billing/invoices/invoice.repository.ts
import prisma from "../../../config/prisma";
import type { InvoiceDTO, PricedInvoice, PricedInvoicePatch } from "./invoice.types";
import { resolveStatus, isTerminal, startOfToday } from "./invoice.status";
import { recomputeBalanceDue } from "./invoice.balance";
import { nanoid } from "nanoid";
import { Prisma } from "../../../generated/client";

function toDTO(invoice: {
  id: string;
  invoiceNumber: string;
  status: string;
  source: string;
  fromParty: unknown;
  toParty: unknown;
  issueDate: Date;
  dueDate: Date;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  total: number;
  currency: string;
  amountPaid: number;
  balanceDue: number;
  depositAmount: number | null;
  notes: string | null;
  brand: unknown;
  clientId: string | null;
  recurringInvoiceId: string | null;
  publicToken: string | null;
  paymentLink: string | null;
  sentAt: Date | null;
  viewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lineItems: { id: string; description: string; quantity: number; unitPrice: number; total: number }[];
}): InvoiceDTO {
  const status = resolveStatus(invoice.status as InvoiceDTO["status"], invoice.dueDate);

  return {
    id:             invoice.id,
    invoiceNumber:  invoice.invoiceNumber,
    status,
    source:         invoice.source as InvoiceDTO["source"],
    from:           invoice.fromParty as InvoiceDTO["from"],
    to:             invoice.toParty   as InvoiceDTO["to"],
    issueDate:      invoice.issueDate.toISOString().split("T")[0],
    dueDate:        invoice.dueDate.toISOString().split("T")[0],
    lineItems:      invoice.lineItems,
    subtotal:       invoice.subtotal,
    taxRate:        invoice.taxRate,
    taxAmount:      invoice.taxAmount,
    discountAmount: invoice.discountAmount,
    total:          invoice.total,
    currency:       invoice.currency,
    amountPaid:     invoice.amountPaid,
    balanceDue:     invoice.balanceDue,
    depositAmount:  invoice.depositAmount ?? undefined,
    notes:          invoice.notes ?? undefined,
    brand:          (invoice.brand as InvoiceDTO["brand"]) ?? undefined,
    clientId:       invoice.clientId ?? undefined,
    recurringInvoiceId: invoice.recurringInvoiceId ?? undefined,
    publicToken:    invoice.publicToken ?? undefined,
    paymentLink:    invoice.paymentLink ?? undefined,
    sentAt:         invoice.sentAt?.toISOString(),
    viewedAt:       invoice.viewedAt?.toISOString(),
    createdAt:      invoice.createdAt.toISOString(),
    updatedAt:      invoice.updatedAt.toISOString(),
  };
}

const INCLUDE_LINE_ITEMS = { lineItems: true } as const;

function generateInvoiceNumber(): string {
  const year = new Date().getFullYear();
  return `INV-${year}-${nanoid(6).toUpperCase()}`;
}

/** Long, random, URL-safe — this is the only thing standing between a
 *  stranger and someone else's invoice, since the public route has no auth. */
export function generatePublicToken(): string {
  return nanoid(32);
}

/* ── Create / List / Get / Update / Delete ──────────────────────────────── */
export async function createInvoice(
  body: PricedInvoice,
  organizationId: string,
  createdById?: string
): Promise<InvoiceDTO> {
  const invoice = await prisma.invoice.create({
    data: {
      invoiceNumber:  body.invoiceNumber ?? generateInvoiceNumber(),
      status:         body.status ?? "draft",
      source:         body.source ?? "manual",
      fromParty:      body.from as object,
      toParty:        body.to   as object,
      issueDate:      new Date(body.issueDate),
      dueDate:        new Date(body.dueDate),
      subtotal:       body.subtotal,
      taxRate:        body.taxRate,
      taxAmount:      body.taxAmount,
      discountAmount: body.discountAmount,
      total:          body.total,
      currency:       body.currency ?? "USD",
      // A brand-new invoice always starts fully unpaid — amountPaid only
      // ever moves via a confirmed payment (payment.repository), never here.
      amountPaid:     0,
      balanceDue:     body.total,
      depositAmount:  body.depositAmount,
      notes:          body.notes,
      brand:          body.brand as object | undefined,
      aiPrompt:       body.aiPrompt,
      aiConfidence:   body.aiConfidence,
      ...(body.promptRunId ? { promptRunId: body.promptRunId } : {}),
      organization:   { connect: { id: organizationId } },
      ...(body.clientId ? { client:    { connect: { id: body.clientId } } } : {}),
      ...(createdById   ? { createdBy: { connect: { id: createdById } } } : {}),
      ...(body.recurringInvoiceId ? { recurringInvoice: { connect: { id: body.recurringInvoiceId } } } : {}),
      lineItems: {
        create: body.lineItems.map((li) => ({
          description: li.description,
          quantity:    li.quantity,
          unitPrice:   li.unitPrice,
          total:       li.total,
        })),
      },
    } as Prisma.InvoiceCreateInput,
    include: INCLUDE_LINE_ITEMS,
  });

  return toDTO(invoice);
}

export async function listInvoices(
  organizationId: string,
  filters?: { status?: string; clientId?: string }
): Promise<InvoiceDTO[]> {
  const invoices = await prisma.invoice.findMany({
    where: {
      organizationId,
      ...(filters?.clientId ? { clientId: filters.clientId }        : {}),
    },
    include: INCLUDE_LINE_ITEMS,
    orderBy: { createdAt: "desc" },
  });
  // Filtered on the shown status: "overdue" depends on today's date, and the
  // stored column only catches up at the hourly sweep.
  const dtos = invoices.map(toDTO);
  return filters?.status ? dtos.filter((i) => i.status === filters.status) : dtos;
}

export async function getInvoice(id: string, organizationId: string): Promise<InvoiceDTO | null> {
  const invoice = await prisma.invoice.findFirst({ where: { id, organizationId }, include: INCLUDE_LINE_ITEMS });
  return invoice ? toDTO(invoice) : null;
}

export async function updateInvoice(
  id: string,
  organizationId: string,
  body: PricedInvoicePatch
): Promise<InvoiceDTO | null> {
  const existing = await prisma.invoice.findFirst({ where: { id, organizationId } });
  if (!existing) return null;

  const invoice = await prisma.invoice.update({
    where: { id },
    data: {
      ...(body.invoiceNumber  ? { invoiceNumber:  body.invoiceNumber } : {}),
      ...(body.status         ? { status:         body.status as any } : {}),
      ...(body.from           ? { fromParty:      body.from as object } : {}),
      ...(body.to             ? { toParty:        body.to   as object } : {}),
      ...(body.issueDate      ? { issueDate:      new Date(body.issueDate) } : {}),
      ...(body.dueDate        ? { dueDate:        new Date(body.dueDate)   } : {}),
      ...(body.subtotal       !== undefined ? { subtotal:       body.subtotal }       : {}),
      ...(body.taxRate        !== undefined ? { taxRate:        body.taxRate }        : {}),
      ...(body.taxAmount      !== undefined ? { taxAmount:      body.taxAmount }      : {}),
      ...(body.discountAmount !== undefined ? { discountAmount: body.discountAmount } : {}),
      // Editing line items changes the total, which can change the
      // outstanding balance even though no new payment happened — keep
      // balanceDue in lockstep with (possibly unchanged) amountPaid.
      ...(body.total          !== undefined
        ? { total: body.total, balanceDue: recomputeBalanceDue(body.total, existing.amountPaid) }
        : {}),
      ...(body.currency       ? { currency:       body.currency }        : {}),
      ...(body.depositAmount  !== undefined ? { depositAmount: body.depositAmount } : {}),
      ...(body.notes          !== undefined ? { notes:          body.notes }          : {}),
      ...(body.brand          !== undefined ? { brand:          body.brand as object } : {}),
      ...(body.clientId       ? { client: { connect: { id: body.clientId } } }        : {}),
      // Marking an invoice paid by hand (no payment webhook) settles it in
      // full: without this the balance stayed at the total, so cash-flow
      // analytics, forecasts and reminders still counted it as owed.
      ...(body.status === "paid" && existing.status !== "paid"
        ? { amountPaid: body.total ?? existing.total, balanceDue: 0, paymentLink: null }
        : {}),
      ...(body.lineItems ? {
        lineItems: {
          deleteMany: {},
          create: body.lineItems.map((li) => ({
            description: li.description,
            quantity:    li.quantity,
            unitPrice:   li.unitPrice,
            total:       li.total,
          })),
        },
      } : {}),
    },
    include: INCLUDE_LINE_ITEMS,
  });

  return toDTO(invoice);
}

/** Drafts only, checked in the DELETE itself so a send can't slip in between. */
export async function deleteDraft(id: string, organizationId: string): Promise<boolean> {
  const { count } = await prisma.invoice.deleteMany({ where: { id, organizationId, status: "draft", payments: { none: {} } } });
  return count === 1;
}

/* ── Mark as sent (status: draft → pending) ──────────────────────────────────
   The status check is part of the UPDATE itself, so of two simultaneous
   sends (a double click) exactly one wins. The loser gets null. */
export async function markSent(
  id: string,
  organizationId: string,
  publicToken: string
): Promise<InvoiceDTO | null> {
  const { count } = await prisma.invoice.updateMany({
    where: { id, organizationId, status: "draft" },
    data:  { status: "pending", sentAt: new Date(), publicToken },
  });
  return count === 1 ? getInvoice(id, organizationId) : null;
}

/** The email never went out: back to an editable draft that can be sent again. */
export async function revertToDraft(id: string, organizationId: string): Promise<void> {
  await prisma.invoice.updateMany({
    where: { id, organizationId, status: { in: ["pending", "viewed"] }, amountPaid: 0 },
    data:  { status: "draft", sentAt: null, viewedAt: null, publicToken: null, paymentLink: null, flutterwaveReference: null },
  });
}

/** Points the public page and reminder emails at the newest checkout. */
export async function setPaymentLink(id: string, organizationId: string, paymentLink: string, reference: string): Promise<void> {
  await prisma.invoice.updateMany({ where: { id, organizationId }, data: { paymentLink, flutterwaveReference: reference } });
}

/* ── Public lookup by token — no organizationId scoping, this IS the
   unauthenticated path the client opens from their email. ──────────────── */
export async function findByPublicToken(token: string): Promise<InvoiceDTO | null> {
  const invoice = await prisma.invoice.findUnique({
    where:   { publicToken: token },
    include: INCLUDE_LINE_ITEMS,
  });
  return invoice ? toDTO(invoice) : null;
}

export async function findOrganizationId(id: string): Promise<string | undefined> {
  return (await prisma.invoice.findUnique({ where: { id }, select: { organizationId: true } }))?.organizationId;
}

/* ── Mark viewed (status: pending → viewed) ───────────────────────────────
   Idempotent: a second, third, nth open updates nothing once viewedAt is
   already set, and never downgrades a paid/partially_paid/cancelled invoice. */
export async function markViewed(id: string): Promise<InvoiceDTO | null> {
  const existing = await prisma.invoice.findUnique({ where: { id }, include: INCLUDE_LINE_ITEMS });
  if (!existing) return null;

  if (existing.viewedAt || isTerminal(existing.status as any)) {
    return toDTO(existing);
  }

  const invoice = await prisma.invoice.update({
    where: { id },
    data: {
      viewedAt: new Date(),
      ...(existing.status === "pending" ? { status: "viewed" } : {}),
    },
    include: INCLUDE_LINE_ITEMS,
  });

  return toDTO(invoice);
}

/** Bulk-flips anything whose due date has passed and is still sitting in
 *  pending/viewed/partially_paid over to overdue. Driven by an hourly job,
 *  not by someone opening the invoice. Returns which invoices flipped
 *  per organization, so callers can react (e.g. rescore client risk) only
 *  for the organizations that changed. */
export async function markOverdueInvoices(): Promise<{ count: number; byOrganization: Map<string, { id: string; balanceDue: number }[]> }> {
  const updated = await prisma.invoice.updateManyAndReturn({
    where: {
      status: { in: ["pending", "viewed", "partially_paid"] } as any,
      dueDate: { lt: startOfToday() },
    },
    data: { status: "overdue" as any },
    select: { id: true, organizationId: true, balanceDue: true },
  });

  const byOrganization = new Map<string, { id: string; balanceDue: number }[]>();
  for (const { organizationId, ...invoice } of updated) {
    byOrganization.set(organizationId, [...(byOrganization.get(organizationId) ?? []), invoice]);
  }
  return { count: updated.length, byOrganization };
}