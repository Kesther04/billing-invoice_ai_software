// server/src/modules/revenue-intelligence/forecast/forecast.validator.ts
import { z } from "zod";
import { USD_RATES } from "../../../shared/utils/currency";

const money = z.number().finite().min(0, "Must be zero or more").max(1e12);

export const cashFlowSettingsSchema = z.object({
  currency: z
    .string()
    .length(3)
    .transform((c) => c.toUpperCase())
    .refine((c) => c in USD_RATES, { message: "Unsupported currency" }),
  // A balance can be negative (overdrawn).
  currentBalance: z.number().finite().min(-1e12).max(1e12),
  /** Defaults to now: "this is my balance today". */
  balanceAsOf: z.coerce.date().optional(),
  monthlyExpenses: money,
  /** 1–28 so every month has that day. null = spread evenly across the month. */
  expenseDayOfMonth: z.number().int().min(1).max(28).nullable().default(null),
  minimumBuffer: money.default(0),
});

export type CashFlowSettingsBody = z.infer<typeof cashFlowSettingsSchema>;
