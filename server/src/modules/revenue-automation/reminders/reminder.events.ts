// server/src/modules/revenue-automation/reminders/reminder.events.ts
import { EventEmitter } from "node:events";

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
  emitReminderFailed(payload: ReminderFailedEvent): void {
    this.emit("reminder.failed", payload);
  }
}

export const reminderEvents = new ReminderEvents();

reminderEvents.on("reminder.sent", (payload: ReminderOutcomeEvent) => {
  console.log("[reminder.events] reminder.sent", payload);
});

reminderEvents.on("reminder.failed", (payload: ReminderFailedEvent) => {
  console.warn("[reminder.events] reminder.failed", payload);
});