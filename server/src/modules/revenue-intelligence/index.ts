import { Router } from "express";
import analyticsRoutes from "./analytics/analytics.routes";
import riskRoutes from "./risk/risk.routes";

const router = Router();

/**
 * /analytics/* — Revenue Intelligence routes
 */
router.use("/analytics", analyticsRoutes);

/**
 * /risk/* — client risk scoring
 */
router.use("/risk", riskRoutes);

export default router;
