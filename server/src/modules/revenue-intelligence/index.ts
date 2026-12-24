import { Router } from "express";
import analyticsRoutes from "./analytics/analytics.routes";
import riskRoutes from "./risk/risk.routes";
import { forecastRouter, cashFlowRouter } from "./forecast/forecast.routes";

const router = Router();

/** /analytics — dashboard: outstanding, overdue, monthly revenue, collection
 *  rate, payment delay (overall + per client), insights */
router.use("/analytics", analyticsRoutes);

/** /risk/* — client risk scoring */
router.use("/risk", riskRoutes);

/** /forecast — expected collections + cash shortage warning */
router.use("/forecast", forecastRouter);

/** /cashflow/settings — bank balance, expenses and buffer for shortage detection */
router.use("/cashflow", cashFlowRouter);

export default router;
