import { sendUnexpectedError } from "../../../shared/utils/httpError";
import type { Request, Response } from "express";
import * as invoiceService from "./invoice.service";
import { NotFoundError, UpstreamError, ValidationError } from "./invoice.service";
import type { CreateInvoiceBody, UpdateInvoiceBody } from "./invoice.types";

/* ── POST /billing/invoices ──────────────────────────────────────────────────── */
export async function createInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;
  const createdById    = (req as any).user?.id;

  if (!organizationId) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    const invoice = await invoiceService.createInvoice(
      req.body as CreateInvoiceBody,
      organizationId,
      createdById
    );
    res.status(201).json(invoice);
  } catch (err) {
    handleError(err, req, res);
  }
}

/* ── GET /billing/invoices ───────────────────────────────────────────────────── */
export async function listInvoices(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;

  if (!organizationId) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    const { status, clientId } = req.query as Record<string, string | undefined>;
    const invoices = await invoiceService.listInvoices(organizationId, { status, clientId });
    res.status(200).json(invoices);
  } catch (err) {
    handleError(err, req, res);
  }
}

/* ── GET /billing/invoices/:id ───────────────────────────────────────────────── */
export async function getInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = (req as any).user?.organizationId;

  if (!organizationId) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    const invoice = await invoiceService.getInvoice((req as any).params.id, organizationId);
    res.status(200).json(invoice);
  } catch (err) {
    handleError(err, req, res);
  }
}

/* ── PATCH /billing/invoices/:id ─────────────────────────────────────────────── */
export async function updateInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;

  if (!organizationId) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    const invoice = await invoiceService.updateInvoice(
      (req as any).params.id,
      organizationId,
      req.body as UpdateInvoiceBody
    );
    res.status(200).json(invoice);
  } catch (err) {
    handleError(err, req, res);
  }
}

/* ── DELETE /billing/invoices/:id ────────────────────────────────────────────── */
export async function deleteInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;

  if (!organizationId) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    await invoiceService.deleteInvoice((req as any).params.id, organizationId);
    res.status(204).send();
  } catch (err) {
    handleError(err, req, res);
  }
}

/* ── POST /billing/invoices/:id/send ─────────────────────────────────────── */
export async function sendInvoice(req: Request, res: Response): Promise<void> {
  const organizationId = req.user?.organizationId;
  const senderEmail    = req.user?.email;

  if (!organizationId) { res.status(401).json({ message: "Unauthorized" }); return; }

  try {
    const invoice = await invoiceService.sendInvoice((req as any).params.id, organizationId, senderEmail);
    res.status(200).json(invoice);
  } catch (err) {
    handleError(err, req, res);
  }
}

/* ── GET /billing/invoices/public/:token — public, no auth ──────────────── */
export async function getPublicInvoice(req: Request, res: Response): Promise<void> {
  try {
    const invoice = await invoiceService.getPublicInvoice((req as any).params.token);
    res.status(200).json(invoice);
  } catch (err) {
    handleError(err, req, res);
  }
}

/* ── POST /billing/invoices/public/:token/view — public, no auth ────────── */
export async function trackInvoiceView(req: Request, res: Response): Promise<void> {
  try {
    await invoiceService.trackPublicView((req as any).params.token, {
      ip:        req.ip,
      userAgent: req.headers["user-agent"],
    });
    res.status(204).send();
  } catch (err) {
    // Tracking must never surface an error state to the client's browser —
    // the invoice they're looking at is unaffected either way.
    res.status(204).send();
  }
}

function handleError(err: unknown, req: Request, res: Response): void {
  if (err instanceof NotFoundError) res.status(404).json({ message: err.message });
  else if (err instanceof ValidationError) res.status(400).json({ message: err.message });
  else if (err instanceof UpstreamError) res.status(502).json({ message: err.message });
  else sendUnexpectedError(err, req, res);
}