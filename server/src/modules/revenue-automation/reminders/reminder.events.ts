// server/src/modules/revenue-automation/reminders/reminder.events.ts
import { EventEmitter } from "node:events";
import { logger } from "../../../shared/utils/logger";

export interface ReminderOutcomeEvent {
  invoiceId:      string;
  organizationId: string;
  ruleId:         string;
}

export interface ReminderSkippedEvent extends ReminderOutcomeEvent {
  reason: string;
}

export interface ReminderFailedEvent extends ReminderOutcomeEvent {
  error: string;
}

/** Outcome bus for the reminders worker — lets anything (risk scoring,
 *  future reminder-log persistence) observe what happened without the
 *  worker needing to know who's listening. */
class ReminderEvents extends EventEmitter {
  emitReminderSent(payload: ReminderOutcomeEvent): void {
    this.emit("reminder.sent", payload);
  }
  emitReminderSkipped(payload: ReminderSkippedEvent): void {
    this.emit("reminder.skipped", payload);
  }
  /** Every retry failed too. "reminder.failed" fires on each attempt. */
  emitReminderGaveUp(payload: ReminderOutcomeEvent): void {
    this.emit("reminder.gave_up", payload);
  }
  emitReminderFailed(payload: ReminderFailedEvent): void {
    this.emit("reminder.failed", payload);
  }
}

export const reminderEvents = new ReminderEvents();

reminderEvents.on("reminder.sent", (payload: ReminderOutcomeEvent) => {
  logger.info(payload, "[reminder.events] reminder.sent");
});

reminderEvents.on("reminder.failed", (payload: ReminderFailedEvent) => {
  logger.warn(payload, "[reminder.events] reminder.failed");
});