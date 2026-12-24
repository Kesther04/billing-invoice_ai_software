// server/src/modules/revenue-intelligence/forecast/forecast.controller.ts
import { sendUnexpectedError } from "../../../shared/utils/httpError";
import type { Request, Response } from "express";
import * as forecastService from "./forecast.service";
import { cashFlowSettingsSchema } from "./forecast.validator";

function orgId(req: Request, res: Response): string | null {
  const organizationId = req.user?.organizationId;
  if (!organizationId) {
    res.status(401).json({ message: "Unauthorized" });
    return null;
  }
  return organizationId;
}

/* GET /revenue/forecast — expected collections + cash shortage check */
export async function getForecastHandler(req: Request, res: Response): Promise<void> {
  const organizationId = orgId(req, res);
  if (!organizationId) return;
  try {
    res.status(200).json(await forecastService.getForecast(organizationId));
  } catch (err) {
    sendUnexpectedError(err, req, res, "Couldn't load the cash flow forecast. Please try again.");
  }
}

/* POST /revenue/forecast/refresh — recompute now, bypassing the cache */
export async function refreshForecastHandler(req: Request, res: Response): Promise<void> {
  const organizationId = orgId(req, res);
  if (!organizationId) return;
  try {
    res.status(200).json(await forecastService.computeForecastForOrganization(organizationId));
  } catch (err) {
    sendUnexpectedError(err, req, res, "Couldn't refresh the cash flow forecast. Please try again.");
  }
}

/* GET /revenue/cashflow/settings — null when not set up yet */
export async function getSettingsHandler(req: Request, res: Response): Promise<void> {
  const organizationId = orgId(req, res);
  if (!organizationId) return;
  try {
    res.status(200).json({ settings: await forecastService.getSettings(organizationId) });
  } catch (err) {
    sendUnexpectedError(err, req, res, "Couldn't load cash flow settings. Please try again.");
  }
}

/* PUT /revenue/cashflow/settings */
export async function saveSettingsHandler(req: Request, res: Response): Promise<void> {
  const organizationId = orgId(req, res);
  if (!organizationId) return;
  const parsed = cashFlowSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: "Invalid cash flow settings", errors: parsed.error.flatten().fieldErrors });
    return;
  }
  const body = parsed.data;
  if (body.balanceAsOf && body.balanceAsOf.getTime() > Date.now() + 60_000) {
    res.status(400).json({ message: "Balance date can't be in the future" });
    return;
  }
  try {
    const result = await forecastService.saveSettings(organizationId, {
      ...body,
      balanceAsOf: body.balanceAsOf ?? new Date(),
    });
    res.status(200).json(result);
  } catch (err) {
    sendUnexpectedError(err, req, res, "Couldn't save cash flow settings. Please try again.");
  }
}
