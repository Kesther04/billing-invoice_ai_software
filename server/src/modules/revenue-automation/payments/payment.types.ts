// server/src/modules/revenue-automation/payments/payment.types.ts
import type { PaymentStatusValue } from "../../../shared/validators/../constants/paymentStatus";

export interface PaymentLinkDTO {
  id:            string;
  invoiceId:     string;
  invoiceNumber: string;
  clientName:    string;
  amount:        number;
  currency:      string;
  url:           string;
  status:        PaymentStatusValue;
  expiresAt:     string | null;
  createdAt:     string;
  paidAt:        string | null;
}

export interface CreatePaymentLinkBody {
  invoiceId: string;
}