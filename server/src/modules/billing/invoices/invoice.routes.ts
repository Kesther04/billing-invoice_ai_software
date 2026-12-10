// server/src/modules/billing/invoices/invoice.routes.ts
import { Router } from "express";
import {
  createInvoice, listInvoices, getInvoice, updateInvoice, deleteInvoice, sendInvoice,
  getPublicInvoice, trackInvoiceView,
} from "./invoice.controller";
import { authMiddleware } from "../../../shared/middlewares/auth.middleware";

const router = Router();

/**
 * Public routes — no auth, the token itself is the access control.
 * Must be registered before authMiddleware, since router.use() applies
 * to every route registered after it.
 */
router.get("/public/:token",        getPublicInvoice);
router.post("/public/:token/view",  trackInvoiceView);

router.use(authMiddleware);

router.post("/",          createInvoice);
router.get("/",           listInvoices);
router.get("/:id",        getInvoice);
router.patch("/:id",      updateInvoice);
router.delete("/:id",     deleteInvoice);
router.post("/:id/send",  sendInvoice);

export default router;