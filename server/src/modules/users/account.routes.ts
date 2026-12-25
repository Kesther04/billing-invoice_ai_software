// src/modules/users/account.routes.ts
// The Settings page. Separate from /auth because the client never refreshes
// an expired access token for /auth requests.

import { Router } from "express";
import {
  changePasswordHandler,
  getAccountHandler,
  renameOrganizationHandler,
  resetInviteCodeHandler,
  signOutOthersHandler,
  updateProfileHandler,
} from "./account.controller";
import { requireAuth, requireRole } from "./jwt.strategy";
import { UserRole } from "./user.types";
import { validateBody } from "../../shared/middlewares/validate.middleware";
import { changePasswordLimiter } from "../../shared/middlewares/rate-limit.middleware";
import { changePasswordSchema, nameSchema } from "../../shared/validators/user.validator";

const router = Router();
const adminOnly = requireRole(UserRole.ADMIN);
const validate = (schema: Parameters<typeof validateBody>[0]) =>
  validateBody(schema, { firstErrorAsMessage: true });

router.use(requireAuth);

router.get("/",                          getAccountHandler);
router.patch("/profile",                 validate(nameSchema), updateProfileHandler);
router.post("/password",                 changePasswordLimiter, validate(changePasswordSchema), changePasswordHandler);
router.post("/sessions/sign-out-others", signOutOthersHandler);
router.patch("/organization",            adminOnly, validate(nameSchema), renameOrganizationHandler);
router.post("/organization/invite-code", adminOnly, resetInviteCodeHandler);

export default router;
