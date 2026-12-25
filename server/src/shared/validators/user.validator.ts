// server/src/shared/validators/user.validator.ts
import { z } from "zod";

const required = (field: string) =>
  z.string({ error: `${field} is required` }).trim().min(1, `${field} is required`);

const newEmail = required("email").email("Enter a valid email address");

// Passwords are never trimmed: spaces are legitimate characters in them.
const newPassword = z
  .string({ error: "password is required" })
  .min(8, "Password must be at least 8 characters");

export const registerIndividualSchema = z.object({
  name:     required("name"),
  email:    newEmail,
  password: newPassword,
});

export const registerCreateOrgSchema = registerIndividualSchema.extend({
  orgName: required("orgName"),
});

export const registerJoinOrgSchema = registerIndividualSchema.extend({
  inviteCode: required("inviteCode"),
});

// Login and forgot-password only check that values are present, so accounts
// created before the rules above existed can still get in.
export const loginSchema = z.object({
  email:    required("email"),
  password: z.string({ error: "password is required" }).min(1, "password is required"),
});

export const forgotPasswordSchema = z.object({
  email: required("email"),
});

export const resetPasswordSchema = z.object({
  token:       required("token"),
  newPassword,
});

/** Renaming yourself or your organization. */
export const nameSchema = z.object({
  name: z.string({ error: "Enter a name" }).trim().min(1, "Enter a name").max(100, "Keep the name under 100 characters"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string({ error: "Enter your current password" }).min(1, "Enter your current password"),
  newPassword,
});
