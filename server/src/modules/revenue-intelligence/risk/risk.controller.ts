// server/src/modules/revenue-intelligence/risk/risk.controller.ts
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
    console.error("[risk.controller] snapshot", err);
    res.status(500).json({ message: "Failed to load client risk scores" });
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
    console.error("[risk.controller] client", err);
    res.status(500).json({ message: "Failed to load client risk score" });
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
    console.error("[risk.controller] recompute", err);
    res.status(500).json({ message: "Failed to recompute client risk scores" });
  }
}
