// server/src/shared/utils/mailer.ts
// The one SMTP connection every email goes through.
import nodemailer from "nodemailer";
import { env } from "../../config/env";

export const mailer = nodemailer.createTransport({
  host:   env.SMTP_HOST,
  port:   Number(env.SMTP_PORT),
  secure: env.SMTP_SECURE === "true",
  auth:   { user: env.SMTP_USER, pass: env.SMTP_PASS },
});

/** "Ada via TraqBill". Passed as an object so nodemailer quotes odd names correctly. */
export const senderAddress = (name?: string) => ({
  name: name ? `${name} via TraqBill` : "TraqBill",
  address: env.SMTP_FROM,
});

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Names, notes and AI text go into HTML emails sent from our domain, so
 *  they must arrive as text, never as markup someone else controls. */
export const escapeHtml = (value: unknown): string => String(value ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]);

export function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export const frontendUrl = (path: string) => `${env.FRONTEND_URL.replace(/\/+$/, "")}${path}`;
