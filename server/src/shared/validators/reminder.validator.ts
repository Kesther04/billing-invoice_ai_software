// server/src/shared/validators/reminder.validator.ts
import { z } from "zod";

export const updateAutomationSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  rules: z
    .array(
      z.object({
        id: z.string(),
        enabled: z.boolean().optional(),
        channel: z.enum(["email", "sms", "whatsapp"]).optional(),
        templateId: z.string().nullable().optional(),
      })
    )
    .optional(),
});

export const saveTemplateSchema = z.object({
  name: z.string().min(1, "name is required"),
  channel: z.enum(["email", "sms", "whatsapp"]).default("email"),
  subject: z.string().optional(),
  body: z.string().min(1, "body is required"),
  isDefault: z.boolean().optional(),
});