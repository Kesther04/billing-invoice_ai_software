// server/src/shared/utils/currency.ts
//
// Server-side currency conversion for cash-flow analytics, which must add
// up invoices billed in different currencies into one reporting currency.
//
// The rates MUST stay identical to the frontend table in
// client/src/shared/utils/formatCurrency.ts (USD_RATES), so the dashboard's
// display-currency switcher and the server's totals agree. They are static
// demo rates. Swap both for a live FX source together.

/** 1 USD = X <currency>. */
export const USD_RATES: Record<string, number> = {
  USD: 1,
  NGN: 1600,
  EUR: 0.92,
  GBP: 0.78,
  GHS: 15.5,
  KES: 129,
  ZAR: 18.2,
  CAD: 1.37,
};

export function isSupportedCurrency(code?: string | null): code is string {
  return !!code && code in USD_RATES;
}

/** Converts via USD. Unknown currencies are returned unconverted, the same
 *  behaviour as the frontend's convertAmount. */
export function convertAmount(amount: number, from: string, to: string): number {
  if (from === to || !isSupportedCurrency(from) || !isSupportedCurrency(to)) return amount;
  return (amount / USD_RATES[from]) * USD_RATES[to];
}

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

/** e.g. "₦850,000" / "$1,250.50", used in plain-language insight text. */
export function formatMoney(amount: number, currency: string): string {
  const whole = Math.abs(amount) >= 1000 || Number.isInteger(amount);
  try {
    return new Intl.NumberFormat(currency === "NGN" ? "en-NG" : "en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(whole ? 0 : 2)}`;
  }
}
