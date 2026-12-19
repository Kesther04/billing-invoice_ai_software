// server/src/shared/constants/reminderIntervals.ts

export type ReminderStage = "gentle" | "firm" | "formal";

export interface ReminderRuleDefinition {
  id: string;
  trigger: "before_due" | "on_due" | "after_due";
  offsetDays: number;
  stage: ReminderStage;
}

/** The fixed escalation cadence: a gentle nudge before/on the due date,
 *  firming up a few days after, and a formal notice if it's still unpaid
 *  two weeks out. An org can enable/disable or re-channel/re-template each
 *  of these (see AutomationSettings) but can't change the cadence itself. */
export const REMINDER_RULES: ReminderRuleDefinition[] = [
  { id: "before-3", trigger: "before_due", offsetDays: -3, stage: "gentle" },
  { id: "on-due", trigger: "on_due", offsetDays: 0, stage: "gentle" },
  { id: "after-3", trigger: "after_due", offsetDays: 3, stage: "firm" },
  { id: "after-7", trigger: "after_due", offsetDays: 7, stage: "firm" },
  { id: "after-14", trigger: "after_due", offsetDays: 14, stage: "formal" },
];

/** Not part of the configurable cadence above — bolted onto an invoice's
 *  schedule only when it belongs to a client whose payment history marks
 *  them high-risk, as one extra early nudge. Never exposed in
 *  AutomationSettings, so there's nothing for an org to toggle. */
export const HIGH_RISK_EXTRA_RULE: ReminderRuleDefinition = {
  id: "before-7",
  trigger: "before_due",
  offsetDays: -7,
  stage: "gentle",
};

const STAGE_ORDER: ReminderStage[] = ["gentle", "firm", "formal"];

/** Bumps a stage up by one notch — used when a high-risk client's history
 *  earns a slightly firmer tone than the rule's own default stage. */
export function escalate(stage: ReminderStage): ReminderStage {
  const i = STAGE_ORDER.indexOf(stage);
  return STAGE_ORDER[Math.min(i + 1, STAGE_ORDER.length - 1)];
}

export function findRule(ruleId: string): ReminderRuleDefinition | undefined {
  if (ruleId === HIGH_RISK_EXTRA_RULE.id) return HIGH_RISK_EXTRA_RULE;
  return REMINDER_RULES.find((r) => r.id === ruleId);
}

export function reminderJobId(invoiceId: string, ruleId: string): string {
  return `reminder:${invoiceId}:${ruleId}`;
}