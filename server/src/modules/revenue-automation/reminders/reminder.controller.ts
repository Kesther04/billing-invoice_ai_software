// server/src/modules/revenue-automation/reminders/reminder.controller.ts
import type { Request, Response } from "express";
import * as reminderRepository from "./reminder.repository";
import { positiveInt } from "../../../shared/utils/query";

export async function getAutomationSettings(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  const settings = await reminderRepository.getOrCreateAutomationSettings(organizationId);
  res.json(settings);
}

export async function updateAutomationSettings(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  try {
    res.json(await reminderRepository.updateAutomationSettings(organizationId, req.body));
  } catch (err) {
    if (!(err instanceof reminderRepository.UnknownTemplateError)) throw err;
    res.status(400).json({ message: "That message template no longer exists. Refresh the page and pick another." });
  }
}

export async function listReminderLog(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  const limit = positiveInt(req.query.limit, 50, 200);
  const log = await reminderRepository.listReminderLog(organizationId, limit);
  res.json(log);
}

export async function createTemplate(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  const template = await reminderRepository.createTemplate(organizationId, req.body);
  res.status(201).json(template);
}

export async function updateTemplate(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  const template = await reminderRepository.updateTemplate(organizationId, (req as any).params.id, req.body);
  if (!template) { res.status(404).json({ message: "Template not found" }); return; }
  res.json(template);
}