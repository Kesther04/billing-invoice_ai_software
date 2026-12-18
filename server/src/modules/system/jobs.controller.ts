// server/src/modules/system/jobs.controller.ts
import type { Request, Response } from "express";
import { getAllQueuesHealth, getQueueHealth, allQueues } from "../../config/queues";

/* ── GET /admin/jobs ──────────────────────────────────────────────────────
   Counts, stuck (long-active) jobs, and recent failures for every queue —
   the "way to see stuck jobs" this phase asked for. */
export async function getJobsHealth(_req: Request, res: Response): Promise<void> {
  const health = await getAllQueuesHealth();
  res.json({ queues: health });
}

/* ── GET /admin/jobs/:queueName ───────────────────────────────────────── */
export async function getJobsHealthForQueue(req: Request, res: Response): Promise<void> {
  const queue = allQueues.find((q) => q.name === req.params.queueName);
  if (!queue) {
    res.status(404).json({ message: `Unknown queue "${req.params.queueName}"` });
    return;
  }
  const health = await getQueueHealth(queue);
  res.json(health);
}