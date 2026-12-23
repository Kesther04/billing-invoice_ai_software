// src/modules/clients/api.ts

import { apiClient } from "../../shared/api/client";
import type {
  CreateClientPayload,
  UpdateClientPayload,
  ListClientsParams,
  OrganizationRiskSnapshot,
  ClientRiskScore,
} from "./types";

export const clientRiskService = {
  /** Every client's score, riskiest first. Computed on the fly if not cached. */
  snapshot: async (): Promise<OrganizationRiskSnapshot> => {
    const response = await apiClient.get("/revenue/risk");
    return response.data;
  },

  forClient: async (clientId: string): Promise<ClientRiskScore> => {
    const response = await apiClient.get(`/revenue/risk/clients/${clientId}`);
    return response.data;
  },

  /** Rescores the organization right now instead of waiting for the next event/cron. */
  recompute: async (): Promise<OrganizationRiskSnapshot> => {
    const response = await apiClient.post("/revenue/risk/recompute");
    return response.data;
  },
};

export const clientService = {
  list: async (params?: ListClientsParams) => {
    const response = await apiClient.get("/clients", { params });
    return response.data;
  },

  getById: async (id: string) => {
    const response = await apiClient.get(`/clients/${id}`);
    return response.data;
  },

  create: async (payload: CreateClientPayload) => {
    const response = await apiClient.post("/clients", payload);
    return response.data;
  },

  update: async (id: string, payload: UpdateClientPayload) => {
    const response = await apiClient.patch(`/clients/${id}`, payload);
    return response.data;
  },

  remove: async (id: string) => {
    const response = await apiClient.delete(`/clients/${id}`);
    return response.data;
  },
};