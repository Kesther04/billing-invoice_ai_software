import { Router } from "express";
import { generateInvoice, getPromptHistory } from "./ai.controller";
import { authMiddleware } from "../../../shared/middlewares/auth.middleware";
import { aiLimiter } from "../../../shared/middlewares/rate-limit.middleware";
import { validateBody } from "../../../shared/middlewares/validate.middleware";
import { generateInvoiceSchema } from "../../../shared/validators/ai.validator";

const router = Router();

// All AI billing routes require authentication
router.use(authMiddleware);

/**
 * POST /billing/ai/generate
 * Parses a natural language prompt into a structured invoice draft.
 * The draft is saved too; the editor updates it via PATCH /billing/invoices/:id.
 */
router.post("/generate", aiLimiter, validateBody(generateInvoiceSchema, { firstErrorAsMessage: true }), generateInvoice);

/**
 * GET /billing/ai/history
 * Returns the last 20 prompt runs for the authenticated org.
 */
router.get("/history", getPromptHistory);

export default router;