// server/src/modules/billing/recurring/recurring.routes.ts
import { Router } from "express";
import {
  createRecurringInvoice, listRecurringInvoices, getRecurringInvoice,
  updateRecurringInvoice, deleteRecurringInvoice,
  pauseRecurringInvoice, resumeRecurringInvoice, cancelRecurringInvoice,
  runNow,
} from "./recurring.controller";
import { authMiddleware } from "../../../shared/middlewares/auth.middleware";
import { validateBody } from "../../../shared/middlewares/validate.middleware";
import { createRecurringInvoiceSchema, updateRecurringInvoiceSchema } from "./recurring.validator";

const router = Router();

router.use(authMiddleware);

router.post("/",               validateBody(createRecurringInvoiceSchema), createRecurringInvoice);
router.get("/",                listRecurringInvoices);
router.post("/run-now",        runNow);
router.get("/:id",             getRecurringInvoice);
router.patch("/:id",           validateBody(updateRecurringInvoiceSchema), updateRecurringInvoice);
router.delete("/:id",          deleteRecurringInvoice);
router.post("/:id/pause",      pauseRecurringInvoice);
router.post("/:id/resume",     resumeRecurringInvoice);
router.post("/:id/cancel",     cancelRecurringInvoice);

export default router;