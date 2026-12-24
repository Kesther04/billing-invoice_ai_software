// server/src/config/payment.ts
import { env } from "./env";

const TIMEOUT_MS = 15_000;

const FLW_BASE_URL = "https://api.flutterwave.com/v3";

interface InitializePaymentParams {
  email:            string;
  name?:            string;
  amountMajorUnits: number; // e.g. 149.99 — Flutterwave takes the major unit directly
  currency?:        string; // Flutterwave supports NGN, USD, GBP, EUR, GHS, KES, ZAR, UGX, TZS and more
  txRef:            string; // your own unique reference, must be unique per attempt
  redirectUrl?:     string;
  meta?:            Record<string, unknown>;
}

interface InitializePaymentResult {
  link:  string; // the hosted Flutterwave checkout URL
  txRef: string;
}

/**
 * Creates a Flutterwave hosted checkout link for an invoice and returns it.
 * Unlike Paystack, Flutterwave takes amounts in the currency's major unit
 * directly — no *100 conversion needed.
 */
export async function createPaymentLink(
  params: InitializePaymentParams
): Promise<InitializePaymentResult> {
  const response = await fetch(`${FLW_BASE_URL}/payments`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.FLUTTERWAVE_SECRET_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      tx_ref:       params.txRef,
      amount:       params.amountMajorUnits,
      currency:     params.currency ?? "NGN",
      redirect_url: params.redirectUrl,
      customer: {
        email: params.email,
        name:  params.name,
      },
      customizations: {
        title: "TraqBill Invoice Payment",
      },
      meta: params.meta,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  const json = (await response.json()) as {
    status:  "success" | "error";
    message: string;
    data?:   { link: string };
  };

  if (!response.ok || json.status !== "success" || !json.data) {
    throw new Error(`Flutterwave: ${json.message || "failed to initialize payment"}`);
  }

  return { link: json.data.link, txRef: params.txRef };
}

export interface VerifiedTransaction {
  id:       number;
  tx_ref:   string;
  status:   string;
  amount:   number;
  currency: string;
}

/**
 * Asks Flutterwave what really happened with a transaction. The webhook's
 * header is a fixed shared secret that doesn't cover the body, so the body
 * alone is never proof of payment. Throws if Flutterwave can't answer.
 */
export async function verifyTransaction(transactionId: number): Promise<VerifiedTransaction> {
  const response = await fetch(`${FLW_BASE_URL}/transactions/${encodeURIComponent(transactionId)}/verify`, {
    headers: { Authorization: `Bearer ${env.FLUTTERWAVE_SECRET_KEY}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const json = (await response.json()) as { status: "success" | "error"; message?: string; data?: VerifiedTransaction };

  if (!response.ok || json.status !== "success" || !json.data) {
    throw new Error(`Flutterwave: could not verify transaction ${transactionId} (${json.message ?? response.status})`);
  }
  return json.data;
}
