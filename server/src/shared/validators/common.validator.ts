// server/src/shared/validators/common.validator.ts
// Field rules shared by invoices, recurring schedules and clients.
import { z } from "zod";
import { USD_RATES } from "../utils/currency";

const MAX_AMOUNT = 1e12;

export const text = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters`);

/** Blank is fine ("no email"); anything else must be a real address. */
export const optionalEmail = text(254).pipe(z.string().email("Enter a valid email address").or(z.literal("")));

/** YYYY-MM-DD that exists: the regex alone accepts 2026-13-45. */
export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, "That date doesn't exist");

export const currencyCode = z
  .string()
  .trim()
  .transform((c) => c.toUpperCase())
  .refine((c) => c in USD_RATES, "That currency isn't supported");

export const partySchema = z.object({
  name:    text(200).optional(),
  email:   optionalEmail.optional(),
  address: text(500).optional(),
  phone:   text(50).optional(),
  company: text(200).optional(),
});

export const lineItemSchema = z.object({
  description: text(1000).min(1, "Add a description"),
  quantity:    z.number().finite().positive("Quantity must be more than zero").max(1e9, "Quantity is too large"),
  unitPrice:   z.number().finite().min(0, "Price can't be negative").max(MAX_AMOUNT, "Price is too large"),
});

export const lineItems = z.array(lineItemSchema).min(1, "Add at least one line item").max(200, "An invoice can have up to 200 line items");
export const taxRate = z.number().finite().min(0, "Tax can't be negative").max(100, "Tax can't be over 100%");
export const discountAmount = z.number().finite().min(0, "The discount can't be negative").max(MAX_AMOUNT);
export const depositAmount = z.number().finite().positive("The deposit must be more than zero").max(MAX_AMOUNT);
export const notes = text(5000);

/* The logo is a data URL from the file upload. Only images or https links:
   it is loaded in the client's browser on the public invoice page. */
export const brandSchema = z.object({
  logoUrl:  z.string().max(1_500_000, "The logo is too large")
             .regex(/^(data:image\/(png|jpe?g|gif|webp|svg\+xml|avif|bmp|x-icon|vnd\.microsoft\.icon);base64,|https:\/\/)/i, "The logo must be an image")
             .optional(),
  color:    z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Pick a valid color").optional(),
  template: z.enum(["classic", "modern", "minimal"]).optional(),
});
