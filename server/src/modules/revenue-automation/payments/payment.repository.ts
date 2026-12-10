// server/src/modules/revenue-automation/payments/payment.repository.ts
import prisma from "../../../config/prisma";
import { Prisma } from "../../../generated/client";
import type { PaymentLinkDTO } from "./payment.types";
import type { PaymentStatusValue } from "../../../shared/constants/paymentStatus";

const INCLUDE_INVOICE = {
  invoice: { select: { invoiceNumber: true, toParty: true } },
} as const;

type PaymentRow = {
  id: string;
  invoiceId: string;
  amount: number;
  currency: string;
  status: string;
  checkoutUrl: string;
  paidAt: Date | null;
  createdAt: Date;
  invoice: { invoiceNumber: string; toParty: unknown };
};

function toPaymentLinkDTO(row: PaymentRow): PaymentLinkDTO {
  const toParty = row.invoice.toParty as { name?: string } | null;
  return {
    id:            row.id,
    invoiceId:     row.invoiceId,
    invoiceNumber: row.invoice.invoiceNumber,
    clientName:    toParty?.name ?? "—",
    amount:        row.amount,
    currency:      row.currency,
    url:           row.checkoutUrl,
    status:        row.status as PaymentLinkDTO["status"],
    expiresAt:     null,
    createdAt:     row.createdAt.toISOString(),
    paidAt:        row.paidAt ? row.paidAt.toISOString() : null,
  };
}

export async function createPayment(input: {
  invoiceId:      string;
  organizationId: string;
  txRef:          string;
  amount:         number;
  currency:       string;
  checkoutUrl:    string;
}): Promise<PaymentLinkDTO> {
  const payment = await prisma.payment.create({
    data: {
      invoiceId:      input.invoiceId,
      organizationId: input.organizationId,
      txRef:          input.txRef,
      amount:         input.amount,
      currency:       input.currency,
      checkoutUrl:    input.checkoutUrl,
      status:         "unpaid",
    },
    include: INCLUDE_INVOICE,
  });
  return toPaymentLinkDTO(payment as unknown as PaymentRow);
}

export async function listPayments(organizationId: string): Promise<PaymentLinkDTO[]> {
  const payments = await prisma.payment.findMany({
    where:   { organizationId },
    include: INCLUDE_INVOICE,
    orderBy: { createdAt: "desc" },
  });
  return payments.map((p) => toPaymentLinkDTO(p as unknown as PaymentRow));
}

export async function findByTxRef(txRef: string) {
  return prisma.payment.findUnique({ where: { txRef } });
}

/**
 * Idempotency gate. Inserts a ledger row keyed uniquely on Flutterwave's
 * own transaction id *before* any state is mutated. The DB's unique
 * constraint — not application logic — is what guarantees a repeated
 * webhook delivery (retry, or Flutterwave's at-least-once guarantee) can
 * never get past this twice, even under concurrent requests.
 *
 * Returns true the first time this providerTransactionId is seen, false
 * on every subsequent delivery of the same event.
 */
export async function recordWebhookEventIfNew(params: {
  paymentId:             string;
  providerTransactionId: string;
  eventType:             string;
  status:                string;
  payload:               unknown;
}): Promise<boolean> {
  try {
    await prisma.paymentWebhookEvent.create({
      data: {
        paymentId:             params.paymentId,
        providerTransactionId: params.providerTransactionId,
        eventType:             params.eventType,
        status:                params.status,
        payload:               params.payload as Prisma.InputJsonValue,
      },
    });
    return true;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return false; // duplicate delivery of an event we've already applied
    }
    throw err;
  }
}

/**
 * Applies a confirmed/failed result to the Payment row and, only when it
 * resolves to "paid", flips the Invoice to paid too — both writes in one
 * transaction so they can never disagree. Guarded against double-paying
 * an invoice that's already paid or cancelled via the updateMany WHERE.
 *
 * Only ever called once per Flutterwave transaction id, because the
 * caller (payment.service) gates on recordWebhookEventIfNew first.
 */
export async function applyPaymentResult(params: {
  paymentId:              string;
  invoiceId:              string;
  confirmedTransactionId: string;
  status:                 PaymentStatusValue;
}): Promise<{ invoiceMarkedPaid: boolean }> {
  return prisma.$transaction(async (tx) => {
    await tx.payment.update({
      where: { id: params.paymentId },
      data: {
        status:                 params.status,
        confirmedTransactionId: params.confirmedTransactionId,
        ...(params.status === "paid" ? { paidAt: new Date() } : {}),
      },
    });

    let invoiceMarkedPaid = false;
    if (params.status === "paid") {
      const result = await tx.invoice.updateMany({
        where: { id: params.invoiceId, status: { notIn: ["paid", "cancelled"] } },
        data:  { status: "paid" },
      });
      invoiceMarkedPaid = result.count > 0;
    }

    return { invoiceMarkedPaid };
  });
}