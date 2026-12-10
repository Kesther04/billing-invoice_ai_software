// server/src/modules/revenue-automation/payments/payment.routes.ts
import { Router } from "express";
import { generatePaymentLink, listPaymentLinks, flutterwaveWebhook } from "./payment.controller";
import { authMiddleware } from "../../../shared/middlewares/auth.middleware";
import { validateBody } from "../../../shared/middlewares/validate.middleware";
import { createPaymentLinkSchema } from "../../../shared/validators/payment.validator";

const router = Router();

/**
 * Public — Flutterwave calls this directly with no bearer token; the
 * "verif-hash" header is the auth. Must be registered before
 * authMiddleware since router.use() applies to everything mounted after it.
 */
router.post("/payments/webhook", flutterwaveWebhook);

router.use(authMiddleware);

router.post("/payment-links", validateBody(createPaymentLinkSchema), generatePaymentLink);
router.get("/payment-links",  listPaymentLinks);

export default router;