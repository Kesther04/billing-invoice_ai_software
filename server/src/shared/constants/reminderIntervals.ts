// server/src/shared/constants/reminderIntervals.ts
export interface ReminderRuleDefinition {
  id: string;
  trigger: "before_due" | "on_due" | "after_due";
  /** Signed days relative to the invoice's dueDate: negative = before,
   *  0 = on, positive = after. */
  offsetDays: number;
}

/**
 * The fixed reminder cadence every invoice follows once it's sent: a
 * nudge a few days before it's due, one right on the due date, then
 * escalating follow-ups after. Per-organization overrides (the
 * AutomationSettings the client already has UI for) are a later phase —
 * everything here reads this one fixed list.
 */
export const REMINDER_RULES: ReminderRuleDefinition[] = [
  { id: "before-3", trigger: "before_due", offsetDays: -3 },
  { id: "on-due",    trigger: "on_due",    offsetDays: 0 },
  { id: "after-3",   trigger: "after_due", offsetDays: 3 },
  { id: "after-7",   trigger: "after_due", offsetDays: 7 },
  { id: "after-14",  trigger: "after_due", offsetDays: 14 },
];

export function reminderJobId(invoiceId: string, ruleId: string): string {
  return `reminder:${invoiceId}:${ruleId}`;
}