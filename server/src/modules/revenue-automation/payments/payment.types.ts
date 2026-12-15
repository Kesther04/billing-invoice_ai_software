// server/src/modules/revenue-automation/payments/payment.types.ts
import type { PaymentStatusValue } from "../../../shared/validators/../constants/paymentStatus";

export type PaymentKindValue = "full" | "deposit" | "partial";

export interface PaymentLinkDTO {
  id:            string;
  invoiceId:     string;
  invoiceNumber: string;
  clientName:    string;
  amount:        number;
  currency:      string;
  kind:          PaymentKindValue;
  url:           string;
  status:        PaymentStatusValue;
  expiresAt:     string | null;
  createdAt:     string;
  paidAt:        string | null;
}

export interface CreatePaymentLinkBody {
  invoiceId: string;
  /** Phase 10 — request a specific amount (deposit or any other partial
   *  amount) instead of the invoice's full outstanding balance. */
  amount?: number;
}