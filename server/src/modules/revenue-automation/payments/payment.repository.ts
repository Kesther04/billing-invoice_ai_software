// server/src/modules/revenue-automation/payments/payment.repository.ts
import prisma from "../../../config/prisma";
import { Prisma } from "../../../generated/client";
import type { PaymentLinkDTO, PaymentKindValue } from "./payment.types";
import type { PaymentStatusValue } from "../../../shared/constants/paymentStatus";
import { recomputeBalanceDue, round2, statusForBalance, type BalanceAffectingStatus } from "../../billing/invoices/invoice.balance";

const INCLUDE_INVOICE = {
  invoice: { select: { invoiceNumber: true, toParty: true } },
} as const;

type PaymentRow = {
  id: string;
  invoiceId: string;
  amount: number;
  currency: string;
  kind: string;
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
    kind:          row.kind as PaymentLinkDTO["kind"],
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
  kind?:          PaymentKindValue;
}): Promise<PaymentLinkDTO> {
  const payment = await prisma.payment.create({
    data: {
      invoiceId:      input.invoiceId,
      organizationId: input.organizationId,
      txRef:          input.txRef,
      amount:         input.amount,
      currency:       input.currency,
      kind:           (input.kind ?? "full") as any,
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

export async function findByCheckoutUrl(invoiceId: string, checkoutUrl: string) {
  return prisma.payment.findFirst({ where: { invoiceId, checkoutUrl }, select: { amount: true, status: true } });
}

/** Undoes createPayment when the invoice it was for never reached the client. */
export async function deleteUnpaidPayment(id: string): Promise<void> {
  await prisma.payment.deleteMany({ where: { id, status: "unpaid", webhookEvents: { none: {} } } });
}

export type PaymentOutcome =
  | { applied: false }
  | { applied: true; invoiceStatus?: BalanceAffectingStatus; amountPaid?: number; balanceDue?: number };

/**
 * Records a final result (paid or failed) for a Flutterwave transaction and,
 * when it's paid, adds the money to the invoice.
 *
 * Everything is one database transaction, starting with a ledger row that is
 * unique per Flutterwave transaction id:
 *  - a repeated delivery hits the unique index and changes nothing, even if
 *    two arrive at the same moment;
 *  - if anything later fails, the ledger row is rolled back too, so
 *    Flutterwave's retry still counts instead of being called a duplicate.
 *
 * amountPaid moves by an atomic increment, never read-then-write, so a
 * deposit and another payment confirming together can't lose one another.
 * A cancelled invoice is never brought back to life by a late payment.
 */
export async function applyPaymentResult(params: {
  paymentId:             string;
  invoiceId:             string;
  providerTransactionId: string;
  eventType:             string;
  status:                Extract<PaymentStatusValue, "paid" | "failed">;
  payload:               unknown;
}): Promise<PaymentOutcome> {
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.paymentWebhookEvent.create({
        data: {
          paymentId:             params.paymentId,
          providerTransactionId: params.providerTransactionId,
          eventType:             params.eventType,
          status:                params.status,
          payload:               params.payload as Prisma.InputJsonValue,
        },
      });

      if (params.status === "failed") {
        // The client may retry on the same link; a failed attempt must not
        // overwrite one that already went through.
        await tx.payment.updateMany({
          where: { id: params.paymentId, status: { not: "paid" } },
          data:  { status: "failed", confirmedTransactionId: params.providerTransactionId },
        });
        return { applied: true as const };
      }

      const payment = await tx.payment.update({
        where: { id: params.paymentId },
        data:  { status: "paid", confirmedTransactionId: params.providerTransactionId, paidAt: new Date() },
      });

      const increment = await tx.invoice.updateMany({
        where: { id: params.invoiceId, status: { not: "cancelled" } },
        data:  { amountPaid: { increment: payment.amount } },
      });
      if (increment.count === 0) return { applied: true as const };

      const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: params.invoiceId } });
      const amountPaid = round2(invoice.amountPaid);
      const balanceDue = recomputeBalanceDue(invoice.total, amountPaid);
      const status = statusForBalance(balanceDue);
      await tx.invoice.update({ where: { id: params.invoiceId }, data: { amountPaid, balanceDue, status } });

      return { applied: true as const, invoiceStatus: status, amountPaid, balanceDue };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { applied: false };
    throw err;
  }
}

/** The bank is still processing it. Not final, so nothing goes in the ledger. */
export async function markPending(paymentId: string): Promise<void> {
  await prisma.payment.updateMany({ where: { id: paymentId, status: "unpaid" }, data: { status: "pending" } });
}
