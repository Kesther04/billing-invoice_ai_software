// server/src/modules/revenue-automation/reminders/reminder.routes.ts
import { Router } from "express";
import {
  getAutomationSettings,
  updateAutomationSettings,
  listReminderLog,
  createTemplate,
  updateTemplate,
} from "./reminder.controller";
import { authMiddleware } from "../../../shared/middlewares/auth.middleware";
import { validateBody } from "../../../shared/middlewares/validate.middleware";
import { updateAutomationSettingsSchema, saveTemplateSchema } from "../../../shared/validators/reminder.validator";

const router = Router();

router.use(authMiddleware);

router.get("/automation/settings", getAutomationSettings);
router.patch("/automation/settings", validateBody(updateAutomationSettingsSchema), updateAutomationSettings);
router.get("/automation/reminders/log", listReminderLog);
router.post("/automation/templates", validateBody(saveTemplateSchema), createTemplate);
router.post("/automation/templates/:id", validateBody(saveTemplateSchema), updateTemplate);

export default router;