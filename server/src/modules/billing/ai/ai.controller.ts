import type { Request, Response } from "express";
import * as aiService from "./ai.service";
import { AIDraftError } from "./ai.service";
import { sendUnexpectedError } from "../../../shared/utils/httpError";

/**
 * POST /billing/ai/generate
 * Body: { prompt: string }
 * Returns: { draft: ParsedInvoiceDraft, promptRunId: string }
 */
export async function generateInvoice(req: Request, res: Response): Promise<void> {
  const { prompt } = req.body as { prompt: string };

  const organizationId = (req as any).user?.organizationId;
  const createdById    = (req as any).user?.id;

  if (!organizationId) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    const result = await aiService.generateInvoiceDraft({
      prompt,
      organizationId,
      createdById,
    });
    res.status(200).json(result);
  } catch (err) {
    if (err instanceof AIDraftError) res.status(422).json({ message: err.message });
    else sendUnexpectedError(err, req, res);
  }
}

/**
 * GET /billing/ai/history
 * Returns the last 20 prompt runs for the authenticated org.
 */
export async function getPromptHistory(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;

  if (!organizationId) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    const history = await aiService.getPromptHistory(organizationId);
    res.status(200).json(history);
  } catch (err) {
    sendUnexpectedError(err, req, res, "Couldn't load your prompt history. Please try again.");
  }
}