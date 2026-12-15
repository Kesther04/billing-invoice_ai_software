import { Router } from "express";
import aiRoutes      from "./ai/ai.routes";
import invoiceRoutes from "./invoices/invoice.routes";
import recurringRoutes from "./recurring/recurring.routes";

const router = Router();

/**
 * /billing/ai/*                 — AI generation + prompt history
 * /billing/invoices/*           — Invoice CRUD + send
 * /billing/recurring-invoices/* — Recurring invoice schedules (Phase 10)
 */
router.use("/ai",                 aiRoutes);
router.use("/invoices",           invoiceRoutes);
router.use("/recurring-invoices", recurringRoutes);

export default router;