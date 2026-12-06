// src/users/auth.service.ts
// All business logic. Controllers call this; this calls the repository.

import bcrypt    from "bcryptjs";
import crypto    from "crypto";
import nodemailer from "nodemailer";
import { env } from "../../config/env";
import { hashToken } from "./hash";

import {
  verifyRefreshToken,
  signAccessToken,
  signRefreshToken,
} from "./jwt.strategy";

import {
  RegisterIndividualDto,
  RegisterCreateOrgDto,
  RegisterJoinOrgDto,
  LoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  AuthResponse,
} from "./user.types";

import {
  findUserByEmail,
  findOrgByEmail,
  findOrgByInviteCode,
  createIndividualWithOrg,
  createOrgWithAdmin,
  createMemberInOrg,
  createPasswordResetToken,
  findValidResetToken,
  markResetTokenUsed,
  updateUserPassword,
  toSafeUser,
  toSafeOrg,
  createUserSession,
  findUserSessionByTokenHash,
  updateUserSession,
  revokeUserSession,
} from "./user.repository";
import { REFRESH_MAX_AGE } from "../../config/auth";

// import { signTokenPair } from "./jwt.strategy";

// ─── Constants ────────────────────────────────────────────────────────────────

const SALT_ROUNDS        = 12;
const RESET_EXPIRY_MS    = 60 * 60 * 1000; // 1 hour

// ─── Mailer setup ─────────────────────────────────────────────────────────────
// Reads from the validated `env` object (not raw process.env) so a missing
// or misspelled SMTP var fails the server at boot, not silently at send time.

const mailer = nodemailer.createTransport({
  host:   env.SMTP_HOST,
  port:   Number(env.SMTP_PORT),
  secure: env.SMTP_SECURE === "true",
  auth: {
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
  },
});

// Verify the SMTP connection once at startup so a bad host/credentials shows
// up immediately in your deploy logs, instead of only on someone's first
// password-reset attempt in production.
mailer.verify().then(
  () => console.log("[mailer] SMTP connection verified — ready to send"),
  (err) => console.error("[mailer] SMTP verification failed — reset emails will NOT send:", err)
);

async function sendResetEmail(toEmail: string, token: string): Promise<void> {
  const url = `${env.FRONTEND_URL.replace(/\/+$/, "")}/auth/reset-password?token=${token}`;

  await mailer.sendMail({
    from:    `"TraqBill" <${env.SMTP_FROM}>`,
    to:      toEmail,
    subject: "Reset your TraqBill password",
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:auto;">
        <h2 style="color:#10b981;">TraqBill — Password Reset</h2>
        <p>We received a request to reset the password for your account.</p>
        <p>
          <a href="${url}"
             style="display:inline-block;background:#10b981;color:#fff;
                    padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">
            Reset Password
          </a>
        </p>
        <p style="color:#6b7280;font-size:13px;">
          This link expires in 1 hour. If you didn't request this, you can safely ignore it.
        </p>
      </div>
    `,
  });
}

async function issueSession(
  payload: ReturnType<typeof buildPayload>,
  options?: {
    ipAddress?: string;
    userAgent?: string;
  }
) {
  const accessToken = signAccessToken(payload);

  const refreshToken = signRefreshToken(payload);

  const tokenHash = hashToken(refreshToken);

  await createUserSession({
    userId: payload.sub,
    tokenHash,
    expiresAt: new Date(Date.now() + REFRESH_MAX_AGE), 
    ipAddress: options?.ipAddress,
    userAgent: options?.userAgent,
  });

  return {
    accessToken,
    refreshToken,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Build the minimal JWT payload from a resolved user + org */
function buildPayload(
  userId:         string,
  email:          string,
  role:           "OWNER" | "ADMIN" | "MEMBER",
  organizationId: string,
  orgType:        "INDIVIDUAL" | "ORGANIZATION"
) {
  return { sub: userId, email, role, organizationId, orgType };
}

/** Generate a URL-safe random invite code for new orgs */
function generateInviteCode(): string {
  return crypto.randomBytes(6).toString("hex").toUpperCase(); // e.g. "A1B2C3D4E5F6"
}

// ─── Register: Individual ─────────────────────────────────────────────────────

export async function registerIndividual(dto: RegisterIndividualDto): Promise<AuthResponse> {
  const existingUser = await findUserByEmail(dto.email);
  if (existingUser) throw new Error("EMAIL_TAKEN");

  const existingOrg = await findOrgByEmail(dto.email);
  if (existingOrg) throw new Error("EMAIL_TAKEN");

  const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

  const { user, org } = await createIndividualWithOrg({
    userName:     dto.name,
    email:        dto.email,
    passwordHash,
  });

  const tokens = await issueSession(
    buildPayload(user.id, user.email, user.role, org.id, org.type)
  );

  return { user: toSafeUser(user), organization: toSafeOrg(org), accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
}

// ─── Register: Create Organisation ───────────────────────────────────────────

export async function registerCreateOrg(dto: RegisterCreateOrgDto): Promise<AuthResponse> {
  const existingUser = await findUserByEmail(dto.email);
  if (existingUser) throw new Error("EMAIL_TAKEN");

  const existingOrg = await findOrgByEmail(dto.email);
  if (existingOrg) throw new Error("EMAIL_TAKEN");

  const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

  const inviteCode = generateInviteCode();

  const { user, org } = await createOrgWithAdmin({
    userName:     dto.name,
    email:        dto.email,
    passwordHash,
    orgName:      dto.orgName,
    inviteCode,
  });

  const tokens = await issueSession(
    buildPayload(user.id, user.email, user.role, org.id, org.type)
  );

  return { user: toSafeUser(user), organization: toSafeOrg(org), accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
}

// ─── Register: Join Organisation ─────────────────────────────────────────────

export async function registerJoinOrg(dto: RegisterJoinOrgDto): Promise<AuthResponse> {
  const existingUser = await findUserByEmail(dto.email);
  if (existingUser) throw new Error("EMAIL_TAKEN");

  const org = await findOrgByInviteCode(dto.inviteCode);
  if (!org) throw new Error("INVALID_INVITE_CODE");

  if (org.type !== "ORGANIZATION") throw new Error("INVALID_INVITE_CODE");

  const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

  const user = await createMemberInOrg({
    userName:       dto.name,
    email:          dto.email,
    passwordHash,
    organizationId: org.id,
  });

  const tokens = await issueSession(
    buildPayload(user.id, user.email, user.role, org.id, org.type)
  );

  return { user: toSafeUser(user), organization: toSafeOrg(org), accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
}

// ─── Login (unified — all roles) ─────────────────────────────────────────────

export async function login(dto: LoginDto): Promise<AuthResponse> {
  const user = await findUserByEmail(dto.email);
  if (!user) throw new Error("INVALID_CREDENTIALS");

  const valid = await bcrypt.compare(dto.password, user.password);
  if (!valid) throw new Error("INVALID_CREDENTIALS");

  const { findOrgById } = await import("./user.repository");
  const org = await findOrgById(user.organizationId);
  if (!org) throw new Error("ORG_NOT_FOUND"); // should never happen with cascade

  const tokens = await issueSession(
    buildPayload(user.id, user.email, user.role, org.id, org.type)
  );

  return { user: toSafeUser(user), organization: toSafeOrg(org), accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
}

// ─── Forgot Password ──────────────────────────────────────────────────────────

export async function forgotPassword(dto: ForgotPasswordDto): Promise<void> {
  // Intentionally silent when the account doesn't exist — this is the ONLY
  // branch allowed to return quietly, and it exists purely to prevent
  // email-enumeration. Everything past this point either succeeds or throws.
  const user = await findUserByEmail(dto.email);
  if (!user) return;

  const rawToken = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + RESET_EXPIRY_MS);

  await createPasswordResetToken({
    userId:         user.id,
    organizationId: user.organizationId,
    token:          rawToken,
    expiresAt,
  });

  // Awaited on purpose. A broken SMTP connection fails identically for
  // every request that reaches this line, so surfacing it doesn't leak
  // anything about this specific email — it just tells the caller (and
  // your logs) that mail delivery is actually broken, instead of the
  // request quietly "succeeding" while nothing gets sent.
  try {
    await sendResetEmail(user.email, rawToken);
  } catch (err) {
    console.error("[auth.service] Reset email failed to send:", err);
    throw new Error("EMAIL_SEND_FAILED");
  }
}

// ─── Reset Password ───────────────────────────────────────────────────────────

export async function resetPassword(dto: ResetPasswordDto): Promise<void> {
  const record = await findValidResetToken(dto.token);
  if (!record) throw new Error("INVALID_OR_EXPIRED_TOKEN");

  const passwordHash = await bcrypt.hash(dto.newPassword, SALT_ROUNDS);

  await updateUserPassword(record.userId, passwordHash);
  await markResetTokenUsed(record.id);
}

export async function refreshSession(refreshToken: string) {
  const payload = verifyRefreshToken(refreshToken);

  const tokenHash = hashToken(refreshToken);

  const session = await findUserSessionByTokenHash(tokenHash);

  if (
    !session ||
    session.revokedAt ||
    session.expiresAt <= new Date()
  ) {
    throw new Error("INVALID_REFRESH_TOKEN");
  }

  const { findUserById, findOrgById } = await import("./user.repository");

  const user = await findUserById(session.userId);
  if (!user) {
    throw new Error("INVALID_REFRESH_TOKEN");
  }

  const org = await findOrgById(user.organizationId);
  if (!org) {
    throw new Error("ORG_NOT_FOUND");
  }

  const newAccessToken = signAccessToken(
    buildPayload(user.id, user.email, user.role, org.id, org.type)
  );

  const newRefreshToken = signRefreshToken(
    buildPayload(user.id, user.email, user.role, org.id, org.type)
  );

  await updateUserSession(session.id, {
    tokenHash: hashToken(newRefreshToken),
    lastUsedAt: new Date(),
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  });

  return {
    user: toSafeUser(user),
    organization: toSafeOrg(org),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}

// ─── Logout ───────────────────────────────────────────────────────────────────
export async function logout(refreshToken: string) {
  const tokenHash = hashToken(refreshToken);

  const session = await findUserSessionByTokenHash(tokenHash);

  if (session) {
    await revokeUserSession(session.id);
  } 
}