// src/modules/clients/index.ts

export { ClientsPage } from "./pages/ClientsPage";
export { ClientForm } from "./components/ClientForm";
export { ClientList } from "./components/ClientList";
export { ClientDetailsCard } from "./components/ClientDetailsCard";
export { ClientRiskBadge } from "./components/ClientRiskBadge";
export { ClientRiskCard } from "./components/ClientRiskCard";
export { ClientRiskPage } from "./pages/ClientRiskPage";
export { useClients } from "./hooks/useClient";
export { useClientRisk, findClientRisk, invalidateClientRisk } from "./hooks/useClientRisk";
export { clientService, clientRiskService } from "./api";
export * from "./types";
