// server/src/modules/billing/recurring/recurring.cron.ts
import cron from "node-cron";
import { generateDueInvoices } from "./recurring.generator";

let started = false;

/**
 * Sweeps every organization's recurring invoices once a day and stamps out
 * whatever's due. A RecurringInvoice's `nextRunDate` is stored as a
 * calendar day at noon UTC (see recurring.dates), so a once-daily sweep is
 * enough — it just needs to run *some time* after midnight on the due day,
 * and the generator catches up anything a missed sweep left behind.
 *
 * Call once at process startup (server.ts). Safe to call more than once —
 * only the first call actually schedules the job.
 */
export function startRecurringInvoiceCron(): void {
  if (started) return;
  started = true;

  cron.schedule("0 1 * * *", async () => {
    try {
      const result = await generateDueInvoices();
      if (result.generated > 0 || result.errors.length > 0) {
        console.log(`[recurring.cron] generated=${result.generated} errors=${result.errors.length}`, result.errors);
      }
    } catch (err) {
      console.error("[recurring.cron] sweep failed:", err);
    }
  });

  console.log("[recurring.cron] scheduled — daily at 01:00 server time");
}