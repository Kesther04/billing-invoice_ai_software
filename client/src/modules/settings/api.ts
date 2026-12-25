import { apiClient } from "../../shared/api/client";
import type { Organization, User } from "../auth/context/AuthContext";

export interface Account {
  user: User;
  organization: Organization;
  /** Only sent to admins of an organization. */
  inviteCode: string | null;
}

const data = <T>(response: { data: { data: T } }): T => response.data.data;

export const accountService = {
  get: async () => data<Account>(await apiClient.get("/account")),
  rename: async (name: string) => data<Account>(await apiClient.patch("/account/profile", { name })),
  renameOrganization: async (name: string) => data<Account>(await apiClient.patch("/account/organization", { name })),
  resetInviteCode: async () => data<Account>(await apiClient.post("/account/organization/invite-code")),
  changePassword: async (currentPassword: string, newPassword: string) => {
    await apiClient.post("/account/password", { currentPassword, newPassword });
  },
  signOutOthers: async () => data<{ signedOut: number }>(await apiClient.post("/account/sessions/sign-out-others")),
};
