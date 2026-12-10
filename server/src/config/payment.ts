// server/src/config/payment.ts
import { env } from "./env";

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

/**
 * Verifies a transaction server-side by its tx_ref — wire this into a
 * /payments/verify route or a webhook handler later (Flutterwave webhooks
 * send a "verif-hash" header you check against FLUTTERWAVE_WEBHOOK_HASH,
 * not covered here since it's Layer 2).
 */
export async function verifyTransactionByReference(
  txRef: string
): Promise<{ status: string; amount: number; currency: string }> {
  const response = await fetch(
    `${FLW_BASE_URL}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(txRef)}`,
    { headers: { Authorization: `Bearer ${env.FLUTTERWAVE_SECRET_KEY}` } }
  );

  const json = (await response.json()) as {
    status: "success" | "error";
    data?:  { status: string; amount: number; currency: string };
  };

  if (!response.ok || json.status !== "success" || !json.data) {
    throw new Error("Flutterwave: failed to verify transaction");
  }

  return json.data;
}