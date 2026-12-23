// server/src/modules/revenue-intelligence/risk/risk.routes.ts
import { Router } from "express";
import { getRiskSnapshotHandler, getClientRiskHandler, recomputeRiskHandler } from "./risk.controller";
import { authMiddleware } from "../../../shared/middlewares/auth.middleware";
import { requireAuth } from "../../users";

const router = Router();

router.use(authMiddleware);

router.get("/",                  requireAuth, getRiskSnapshotHandler);
router.get("/clients/:clientId", requireAuth, getClientRiskHandler);
router.post("/recompute",        requireAuth, recomputeRiskHandler);

export default router;
