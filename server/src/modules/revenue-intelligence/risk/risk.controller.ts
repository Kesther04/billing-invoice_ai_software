// server/src/modules/revenue-intelligence/risk/risk.controller.ts
import { sendUnexpectedError } from "../../../shared/utils/httpError";
import type { Request, Response } from "express";
import * as riskService from "./risk.service";

function orgId(req: Request, res: Response): string | null {
  const organizationId = req.user?.organizationId;
  if (!organizationId) {
    res.status(401).json({ message: "Unauthorized" });
    return null;
  }
  return organizationId;
}

/* GET /revenue/risk — every client's score, riskiest first */
export async function getRiskSnapshotHandler(req: Request, res: Response): Promise<void> {
  const organizationId = orgId(req, res);
  if (!organizationId) return;
  try {
    const snapshot = await riskService.getRiskSnapshot(organizationId);
    res.status(200).json(snapshot);
  } catch (err) {
    sendUnexpectedError(err, req, res, "Couldn't load client risk scores. Please try again.");
  }
}

/* GET /revenue/risk/clients/:clientId */
export async function getClientRiskHandler(req: Request, res: Response): Promise<void> {
  const organizationId = orgId(req, res);
  if (!organizationId) return;
  try {
    const score = await riskService.getClientRisk(organizationId, String(req.params.clientId));
    if (!score) {
      res.status(404).json({ message: "No risk score for this client yet. They have no invoices." });
      return;
    }
    res.status(200).json(score);
  } catch (err) {
    sendUnexpectedError(err, req, res, "Couldn't load client risk score. Please try again.");
  }
}

/* POST /revenue/risk/recompute — synchronous rescore for this org */
export async function recomputeRiskHandler(req: Request, res: Response): Promise<void> {
  const organizationId = orgId(req, res);
  if (!organizationId) return;
  try {
    const snapshot = await riskService.computeRiskForOrganization(organizationId);
    res.status(200).json(snapshot);
  } catch (err) {
    sendUnexpectedError(err, req, res, "Couldn't recompute client risk scores. Please try again.");
  }
}
