// server/src/modules/billing/recurring/recurring.controller.ts
import { sendUnexpectedError } from "../../../shared/utils/httpError";
import type { Request, Response } from "express";
import * as recurringService from "./recurring.service";
import { NotFoundError, ValidationError } from "./recurring.service";
import type { CreateRecurringInvoiceBody, UpdateRecurringInvoiceBody } from "./recurring.types";

export async function createRecurringInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;
  const createdById    = (req as any).user?.id;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  try {
    const rec = await recurringService.createRecurringInvoice(req.body as CreateRecurringInvoiceBody, organizationId, createdById);
    res.status(201).json(rec);
  } catch (err) {
    handleError(err, req, res);
  }
}

export async function listRecurringInvoices(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  try {
    res.status(200).json(await recurringService.listRecurringInvoices(organizationId));
  } catch (err) {
    handleError(err, req, res);
  }
}

export async function getRecurringInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  try {
    res.status(200).json(await recurringService.getRecurringInvoice((req as any).params.id, organizationId));
  } catch (err) {
    handleError(err, req, res);
  }
}

export async function updateRecurringInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  try {
    const rec = await recurringService.updateRecurringInvoice(
      (req as any).params.id, organizationId, req.body as UpdateRecurringInvoiceBody
    );
    res.status(200).json(rec);
  } catch (err) {
    handleError(err, req, res);
  }
}

export async function deleteRecurringInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  try {
    await recurringService.deleteRecurringInvoice((req as any).params.id, organizationId);
    res.status(204).send();
  } catch (err) {
    handleError(err, req, res);
  }
}

export async function pauseRecurringInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }
  try {
    res.status(200).json(await recurringService.pauseRecurringInvoice((req as any).params.id, organizationId));
  } catch (err) {
    handleError(err, req, res);
  }
}

export async function resumeRecurringInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }
  try {
    res.status(200).json(await recurringService.resumeRecurringInvoice((req as any).params.id, organizationId));
  } catch (err) {
    handleError(err, req, res);
  }
}

export async function cancelRecurringInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }
  try {
    res.status(200).json(await recurringService.cancelRecurringInvoice((req as any).params.id, organizationId));
  } catch (err) {
    handleError(err, req, res);
  }
}

/** POST /billing/recurring-invoices/run-now — generate this organization's
 *  due invoices now instead of waiting for the daily sweep. */
export async function runNow(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }
  try {
    const result = await recurringService.runNow(organizationId);
    res.status(200).json(result);
  } catch (err) {
    handleError(err, req, res);
  }
}

function handleError(err: unknown, req: Request, res: Response): void {
  if (err instanceof NotFoundError) res.status(404).json({ message: err.message });
  else if (err instanceof ValidationError) res.status(400).json({ message: err.message });
  else sendUnexpectedError(err, req, res);
}