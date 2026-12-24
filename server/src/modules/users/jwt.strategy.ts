// src/users/jwt.strategy.ts

import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env";
import { ACCESS_EXPIRY, REFRESH_EXPIRY } from "../../config/auth";
import { Request, Response, NextFunction } from "express";
import { JwtPayload, UserRole, OrganizationType } from "./user.types";

const ACCESS_SECRET  = env.JWT_ACCESS_SECRET;
const REFRESH_SECRET = env.JWT_REFRESH_SECRET;

// ─── Sign ─────────────────────────────────────────────────────────────────────

export function signAccessToken(payload: Omit<JwtPayload, "iat" | "exp">): string {
  return jwt.sign(payload, ACCESS_SECRET, { expiresIn: ACCESS_EXPIRY } as jwt.SignOptions);
}

export function signRefreshToken(payload: Omit<JwtPayload, "iat" | "exp">): string {
  // jwtid makes each token unique. Without it, two logins in the same second
  // produce identical tokens and the second fails on UserSession.tokenHash.
  return jwt.sign(payload, REFRESH_SECRET, { expiresIn: REFRESH_EXPIRY, jwtid: randomUUID() } as jwt.SignOptions);
}



// ─── Verify ───────────────────────────────────────────────────────────────────

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, ACCESS_SECRET) as JwtPayload;
}

export function verifyRefreshToken(token: string): JwtPayload {
  return jwt.verify(token, REFRESH_SECRET) as JwtPayload;
}

// ─── Middleware: requireAuth ──────────────────────────────────────────────────

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    res.status(401).json({ success: false, message: "Missing or malformed Authorization header" });
    return;
  }

  try {
    req.user = verifyAccessToken(header.slice(7));
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      res.status(401).json({ success: false, message: "Access token expired" });
      return;
    }
    res.status(401).json({ success: false, message: "Invalid access token" });
  }
}

// ─── Middleware: requireRole ──────────────────────────────────────────────────

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: "Unauthenticated" });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ success: false, message: "Insufficient permissions" });
      return;
    }
    next();
  };
}

// ─── Middleware: requireOrgType ───────────────────────────────────────────────
// Useful guard e.g. requireOrgType("ORGANIZATION") for org-only routes

export function requireOrgType(...types: OrganizationType[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, message: "Unauthenticated" });
      return;
    }
    if (!types.includes(req.user.orgType)) {
      res.status(403).json({ success: false, message: "This action is not available for your account type" });
      return;
    }
    next();
  };
}

// ─── Express type augmentation ────────────────────────────────────────────────

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}