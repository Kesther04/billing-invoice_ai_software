// server/src/modules/revenue-automation/reminders/reminder.controller.ts
import type { Request, Response } from "express";
import * as reminderRepository from "./reminder.repository";

export async function getAutomationSettings(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  const settings = await reminderRepository.getOrCreateAutomationSettings(organizationId);
  res.json(settings);
}

export async function updateAutomationSettings(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  const settings = await reminderRepository.updateAutomationSettings(organizationId, req.body);
  res.json(settings);
}

export async function listReminderLog(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  const limit = req.query.limit ? Number(req.query.limit) : undefined;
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