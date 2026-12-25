// src/modules/users/account.controller.ts
import type { Request, Response } from "express";
import * as accountService from "./account.service";
import { sendUnexpectedError } from "../../shared/utils/httpError";

// A wrong password is a 400: the client treats 401 as an expired session.
const SERVICE_ERRORS: Record<string, { status: number; message: string }> = {
  ACCOUNT_NOT_FOUND: { status: 404, message: "We couldn't find your account. Please sign in again." },
  WRONG_PASSWORD:    { status: 400, message: "Your current password isn't right" },
};

/** Every handler here answers with { success, data } and shares one error map. */
const handle = (fn: (req: Request) => Promise<unknown>) =>
  async (req: Request, res: Response): Promise<void> => {
    try {
      res.status(200).json({ success: true, data: await fn(req) });
    } catch (err) {
      const known = err instanceof Error ? SERVICE_ERRORS[err.message] : undefined;
      if (known) res.status(known.status).json({ success: false, message: known.message });
      else sendUnexpectedError(err, req, res);
    }
  };

export const getAccountHandler         = handle((req) => accountService.getAccount(req.user!));
export const updateProfileHandler      = handle((req) => accountService.updateProfile(req.user!, req.body.name));
export const renameOrganizationHandler = handle((req) => accountService.renameOrganization(req.user!, req.body.name));
export const resetInviteCodeHandler    = handle((req) => accountService.resetInviteCode(req.user!));

export const changePasswordHandler = handle(async (req) => {
  await accountService.changePassword(req.user!, req.body, req.cookies?.refreshToken);
  return null;
});

export const signOutOthersHandler = handle(async (req) => ({
  signedOut: await accountService.signOutOtherDevices(req.user!, req.cookies?.refreshToken),
}));
