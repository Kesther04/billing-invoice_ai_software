// server/src/modules/billing/invoices/invoice.routes.ts
import { Router } from "express";
import {
  createInvoice, listInvoices, getInvoice, updateInvoice, deleteInvoice, sendInvoice,
  getPublicInvoice, trackInvoiceView,
} from "./invoice.controller";
import { authMiddleware } from "../../../shared/middlewares/auth.middleware";
import { sendLimiter } from "../../../shared/middlewares/rate-limit.middleware";
import { validateBody } from "../../../shared/middlewares/validate.middleware";
import { createInvoiceSchema, updateInvoiceSchema } from "../../../shared/validators/invoice.validator";

const router = Router();

/**
 * Public routes — no auth, the token itself is the access control.
 * Must be registered before authMiddleware, since router.use() applies
 * to every route registered after it.
 */
router.get("/public/:token",        getPublicInvoice);
router.post("/public/:token/view",  trackInvoiceView);

router.use(authMiddleware);

router.post("/",          validateBody(createInvoiceSchema), createInvoice);
router.get("/",           listInvoices);
router.get("/:id",        getInvoice);
router.patch("/:id",      validateBody(updateInvoiceSchema), updateInvoice);
router.delete("/:id",     deleteInvoice);
router.post("/:id/send",  sendLimiter, sendInvoice);

export default router;