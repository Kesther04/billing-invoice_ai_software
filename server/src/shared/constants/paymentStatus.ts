// server/src/shared/constants/paymentStatus.ts
export const PAYMENT_STATUS = {
  UNPAID:   "unpaid",
  PENDING:  "pending",
  PAID:     "paid",
  FAILED:   "failed",
  REFUNDED: "refunded",
} as const;

export type PaymentStatusValue = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

/** Maps a Flutterwave transaction status string onto our internal status. */
export function mapFlutterwaveStatus(flwStatus: string): PaymentStatusValue {
  switch (flwStatus.toLowerCase()) {
    case "successful": return PAYMENT_STATUS.PAID;
    case "failed":      return PAYMENT_STATUS.FAILED;
    case "cancelled":   return PAYMENT_STATUS.FAILED;
    case "pending":     return PAYMENT_STATUS.PENDING;
    default:            return PAYMENT_STATUS.PENDING;
  }
}