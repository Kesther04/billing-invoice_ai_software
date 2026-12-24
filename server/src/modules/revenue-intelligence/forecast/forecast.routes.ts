// server/src/modules/revenue-intelligence/forecast/forecast.routes.ts
import { Router } from "express";
import { authMiddleware } from "../../../shared/middlewares/auth.middleware";
import { requireAuth } from "../../users";
import { getForecastHandler, refreshForecastHandler, getSettingsHandler, saveSettingsHandler } from "./forecast.controller";

/** Mounted at /revenue/forecast */
export const forecastRouter = Router();
forecastRouter.use(authMiddleware);
forecastRouter.get("/",         requireAuth, getForecastHandler);
forecastRouter.post("/refresh", requireAuth, refreshForecastHandler);

/** Mounted at /revenue/cashflow */
export const cashFlowRouter = Router();
cashFlowRouter.use(authMiddleware);
cashFlowRouter.get("/settings", requireAuth, getSettingsHandler);
cashFlowRouter.put("/settings", requireAuth, saveSettingsHandler);
