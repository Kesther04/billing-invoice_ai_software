// src/modules/users/account.service.ts
// What a signed-in user can change about themselves and their organization.

import bcrypt from "bcryptjs";
import { hashToken } from "./hash";
import { generateInviteCode, SALT_ROUNDS } from "./auth.service";
import type { JwtPayload, SafeOrg, SafeUser } from "./user.types";
import {
  findOrgById,
  findUserById,
  invalidateResetTokens,
  revokeOtherUserSessions,
  toSafeOrg,
  toSafeUser,
  updateOrganization,
  updateUserName,
  updateUserPassword,
} from "./user.repository";

export interface AccountDTO {
  user:         SafeUser;
  organization: SafeOrg;
  /** Admins of an organization only: anyone holding it can join. */
  inviteCode:   string | null;
}

export async function getAccount(auth: JwtPayload): Promise<AccountDTO> {
  const [user, org] = await Promise.all([findUserById(auth.sub), findOrgById(auth.organizationId)]);
  if (!user || !org) throw new Error("ACCOUNT_NOT_FOUND");
  return {
    user: toSafeUser(user),
    organization: toSafeOrg(org),
    inviteCode: user.role === "ADMIN" ? org.inviteCode : null,
  };
}

export async function updateProfile(auth: JwtPayload, name: string): Promise<AccountDTO> {
  await updateUserName(auth.sub, name);
  // An individual's organization is just their own name (see registration).
  if (auth.orgType === "INDIVIDUAL") await updateOrganization(auth.organizationId, { name });
  return getAccount(auth);
}

export async function renameOrganization(auth: JwtPayload, name: string): Promise<AccountDTO> {
  await updateOrganization(auth.organizationId, { name });
  return getAccount(auth);
}

/** The old code stops working at once; people who already joined stay. */
export async function resetInviteCode(auth: JwtPayload): Promise<AccountDTO> {
  await updateOrganization(auth.organizationId, { inviteCode: generateInviteCode() });
  return getAccount(auth);
}

export async function changePassword(
  auth: JwtPayload,
  dto: { currentPassword: string; newPassword: string },
  refreshToken?: string
): Promise<void> {
  const user = await findUserById(auth.sub);
  if (!user) throw new Error("ACCOUNT_NOT_FOUND");
  if (!(await bcrypt.compare(dto.currentPassword, user.password))) throw new Error("WRONG_PASSWORD");

  await updateUserPassword(user.id, await bcrypt.hash(dto.newPassword, SALT_ROUNDS));
  // Someone else may know the old password: end their sessions and any
  // reset link still sitting in an inbox. This device stays signed in.
  await Promise.all([invalidateResetTokens(user.id), signOutOtherDevices(auth, refreshToken)]);
}

export async function signOutOtherDevices(auth: JwtPayload, refreshToken?: string): Promise<number> {
  return revokeOtherUserSessions(auth.sub, refreshToken ? hashToken(refreshToken) : undefined);
}
