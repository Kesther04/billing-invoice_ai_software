// src/modules/clients/client.controller.ts
// HTTP layer only. Validates body shape, delegates to service, formats response.

import { Request, Response } from "express";
import { create, getById, list, update, remove } from "./client.service";
import { sendUnexpectedError } from "../../shared/utils/httpError";
import { positiveInt } from "../../shared/utils/query";

// ─── Error map ────────────────────────────────────────────────────────────────

const SERVICE_ERRORS: Record<string, { status: number; message: string }> = {
  CLIENT_EMAIL_TAKEN: { status: 409, message: "A client with this email already exists" },
  CLIENT_NOT_FOUND:   { status: 404, message: "Client not found" },
  CLIENT_HAS_INVOICES:{ status: 409, message: "This client has invoices, so they can't be deleted" },
};

function handleError(err: unknown, req: Request, res: Response): void {
  if (err instanceof Error && SERVICE_ERRORS[err.message]) {
    const { status, message } = SERVICE_ERRORS[err.message];
    res.status(status).json({ success: false, message });
    return;
  }
  sendUnexpectedError(err, req, res);
}

// ─── POST /clients ────────────────────────────────────────────────────────────
// Body: { name, email?, phone?, company?, address? }

export async function createClientHandler(req: Request, res: Response): Promise<void> {
  const { name, email, phone, company, address } = req.body;
  const organizationId = req.user!.organizationId;

  try {
    const client = await create({ organizationId, name, email, phone, company, address });
    res.status(201).json({ success: true, data: client });
  } catch (err) {
    handleError(err, req, res);
  }
}

// ─── GET /clients/:id ──────────────────────────────────────────────────────────

export async function getClientHandler(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const organizationId = req.user!.organizationId;

  try {
    const client = await getById(id as string, organizationId);
    res.status(200).json({ success: true, data: client });
  } catch (err) {
    handleError(err, req, res);
  }
}

// ─── GET /clients ──────────────────────────────────────────────────────────────
// Query: ?search=&page=&limit=

export async function listClientsHandler(req: Request, res: Response): Promise<void> {
  const organizationId = req.user!.organizationId;
  const { search, page, limit } = req.query;

  try {
    const result = await list({
      organizationId,
      search: typeof search === "string" ? search.trim().slice(0, 200) : undefined,
      page:   positiveInt(page, 1, 100_000),
      limit:  positiveInt(limit, 20, 100),
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    handleError(err, req, res);
  }
}

// ─── PATCH /clients/:id ─────────────────────────────────────────────────────────

export async function updateClientHandler(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const organizationId = req.user!.organizationId;
  const { name, email, phone, company, address } = req.body;

  try {
    const client = await update(id as string , organizationId, { name, email, phone, company, address });
    res.status(200).json({ success: true, data: client });
  } catch (err) {
    handleError(err, req, res);
  }
}

// ─── DELETE /clients/:id ────────────────────────────────────────────────────────

export async function deleteClientHandler(req: Request, res: Response): Promise<void> {
  const { id } = req.params;
  const organizationId = req.user!.organizationId;

  try {
    await remove(id as string, organizationId);
    res.status(200).json({ success: true, message: "Client deleted successfully" });
  } catch (err) {
    handleError(err, req, res);
  }
}