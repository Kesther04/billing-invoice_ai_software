// src/users/auth.controller.ts
// HTTP layer only. Validates body shape, delegates to service, formats response.

import { Request, Response } from "express";
import {
  registerIndividual,
  registerCreateOrg,
  registerJoinOrg,
  login,
  forgotPassword,
  resetPassword,
  refreshSession,
  logout,
} from "./auth.service";
import { REFRESH_MAX_AGE } from "../../config/auth";

// ─── Error map ────────────────────────────────────────────────────────────────

const SERVICE_ERRORS: Record<string, { status: number; message: string }> = {
  EMAIL_TAKEN:              { status: 409, message: "An account with this email already exists" },
  INVALID_INVITE_CODE:      { status: 400, message: "Invalid invite code — no matching organization found" },
  INVALID_CREDENTIALS:      { status: 401, message: "Invalid email or password" },
  INVALID_REFRESH_TOKEN:    { status: 401, message: "Invalid or expired refresh token" },
  ORG_NOT_FOUND:            { status: 500, message: "Associated organization not found" },
  INVALID_OR_EXPIRED_TOKEN: { status: 400, message: "This reset link is invalid or has expired" },
  EMAIL_SEND_FAILED:        { status: 502, message: "We couldn't send the reset email right now. Please try again in a few minutes." },
};

function handleError(err: unknown, res: Response): void {
  if (err instanceof Error && SERVICE_ERRORS[err.message]) {
    const { status, message } = SERVICE_ERRORS[err.message];
    res.status(status).json({ success: false, message });
    return;
  }
  console.error("[auth.controller]", err);
  res.status(500).json({ success: false, message: "Internal server error" });
}


// ─── POST /auth/register/individual ──────────────────────────────────────────

export async function registerIndividualHandler(req: Request, res: Response): Promise<void> {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    res.status(400).json({ success: false, message: "name, email and password are required" });
    return;
  }

  try {
    const result = await registerIndividual({ name, email, password });
    const response = setRefreshTokenCookie(res, result);
    res.status(201).json({ success: true, data: response });
  } catch (err) {
    handleError(err, res);
  }
}

// ─── POST /auth/register/create-org ──────────────────────────────────────────

export async function registerCreateOrgHandler(req: Request, res: Response): Promise<void> {
  const { name, email, password, orgName } = req.body;

  if (!name || !email || !password || !orgName) {
    res.status(400).json({
      success: false,
      message: "name, email, password and orgName are required",
    });
    return;
  }

  try {
    const result = await registerCreateOrg({ name, email, password, orgName });
    const response = setRefreshTokenCookie(res, result);
    res.status(201).json({ success: true, data: response });
  } catch (err) {
    handleError(err, res);
  }
}

// ─── POST /auth/register/join-org ─────────────────────────────────────────────

export async function registerJoinOrgHandler(req: Request, res: Response): Promise<void> {
  const { name, email, password, inviteCode } = req.body;

  if (!name || !email || !password || !inviteCode) {
    res.status(400).json({
      success: false,
      message: "name, email, password and inviteCode are required",
    });
    return;
  }

  try {
    const result = await registerJoinOrg({ name, email, password, inviteCode });
    const response = setRefreshTokenCookie(res, result);
    res.status(201).json({ success: true, data: response });
  } catch (err) {
    handleError(err, res);
  }
}

// ─── POST /auth/login ─────────────────────────────────────────────────────────

export async function loginHandler(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ success: false, message: "email and password are required" });
    return;
  }

  try {
    const result = await login({ email, password });
    const response = setRefreshTokenCookie(res, result);
    res.status(200).json({ success: true, data: response });
  } catch (err) {
    handleError(err, res);
  }
}

// ─── POST /auth/forgot-password ───────────────────────────────────────────────

export async function forgotPasswordHandler(req: Request, res: Response): Promise<void> {
  const { email } = req.body;

  if (!email) {
    res.status(400).json({ success: false, message: "email is required" });
    return;
  }

  try {
    await forgotPassword({ email });
    // Always 200 here — this line only runs when nothing threw, i.e. either
    // the account doesn't exist (silent by design) or the email genuinely
    // sent. A real send failure throws EMAIL_SEND_FAILED above and is
    // caught below instead of reaching this response.
    res.status(200).json({
      success: true,
      message: "If an account with that email exists, a reset link has been sent",
    });
  } catch (err) {
    handleError(err, res);
  }
}

// ─── POST /auth/reset-password ────────────────────────────────────────────────

export async function resetPasswordHandler(req: Request, res: Response): Promise<void> {
  const { token, newPassword } = req.body;

  if (!token || !newPassword) {
    res.status(400).json({ success: false, message: "token and newPassword are required" });
    return;
  }

  if (typeof newPassword === "string" && newPassword.length < 8) {
    res.status(400).json({ success: false, message: "Password must be at least 8 characters" });
    return;
  }

  try {
    await resetPassword({ token, newPassword });
    res.status(200).json({ success: true, message: "Password updated successfully" });
  } catch (err) {
    handleError(err, res);
  }
}

// ─── GET /auth/me ─────────────────────────────────────────────────────────────

export async function getMeHandler(req: Request, res: Response): Promise<void> {
  res.status(200).json({ success: true, data: req.user });
}

// ─── POST /auth/refresh ───────────────────────────────────────────────────────

export async function refreshHandler(
  req: Request,
  res: Response
): Promise<void> {
  const refreshToken = req.cookies?.refreshToken;

  if (!refreshToken) {
    res.status(401).json({
      success: false,
      message: "Refresh token missing",
    });
    return;
  }

  try {
    const result = await refreshSession(refreshToken);
    const response = setRefreshTokenCookie(res, result);

    res.status(200).json({
      success: true,
      data: response,
    });
  } catch (err) {
    handleError(err, res);
  }
}

// ─── POST /auth/logout ────────────────────────────────────────────────────────

export async function logoutHandler(
  req: Request,
  res: Response
): Promise<void> {
  const refreshToken = req.cookies?.refreshToken;

  if (refreshToken) {
    try {
     await logout(refreshToken);
    } catch (err) {
      console.error("[logoutHandler]", err);
    }
  }

  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/",
  });

  res.status(200).json({
    success: true,
    message: "Logged out successfully",
  });
}

//─── Set Refresh Token Cookie ────────────────────────────────────────────────

const setRefreshTokenCookie = (res: Response, data: any) => {
  res.cookie("refreshToken", data.refreshToken, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    maxAge: REFRESH_MAX_AGE,
    path: "/",
  });

  const { refreshToken, ...response } = data;
  return response;
};