// server/src/modules/revenue-automation/payments/payment.controller.ts
import type { Request, Response } from "express";
import * as paymentService from "./payment.service";
import { NotFoundError, ValidationError } from "./payment.service";

/* ── POST /payment-links ─────────────────────────────────────────────────── */
export async function generatePaymentLink(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  try {
    const link = await paymentService.generatePaymentLink(
      req.body.invoiceId,
      organizationId,
      req.body.amount // Phase 10 — optional deposit/partial amount
    );
    res.status(201).json(link);
  } catch (err) {
    handleError(err, res);
  }
}

/* ── GET /payment-links ──────────────────────────────────────────────────── */
export async function listPaymentLinks(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  try {
    const links = await paymentService.listPaymentLinks(organizationId);
    res.status(200).json(links);
  } catch (err) {
    handleError(err, res);
  }
}

/* ── POST /payments/webhook — public, Flutterwave calls this directly ───── */
export async function flutterwaveWebhook(req: Request, res: Response): Promise<void> {
  const signature = req.headers["verif-hash"];
  const result = await paymentService.handleWebhook(
    req.body,
    Array.isArray(signature) ? signature[0] : signature
  );
  res.status(result.status).json(result.body);
}

function handleError(err: unknown, res: Response): void {
  if (err instanceof NotFoundError)      res.status(404).json({ message: err.message });
  else if (err instanceof ValidationError) res.status(400).json({ message: err.message });
  else {
    console.error("[payment.controller]", err);
    res.status(500).json({ message: err instanceof Error ? err.message : "Internal server error" });
  }
}