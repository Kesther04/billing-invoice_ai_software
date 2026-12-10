// server/src/modules/revenue-automation/index.ts
import { Router } from "express";
import paymentRoutes from "./payments/payment.routes";

const router = Router();

/**
 * Mounted at the app root (no shared prefix) because the client's
 * automationService already calls these as root-level paths:
 * POST/GET /payment-links and POST /payments/webhook (Flutterwave → us).
 */
router.use(paymentRoutes);

export default router;