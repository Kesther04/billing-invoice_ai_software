// src/modules/clients/index.ts

export { ClientsPage } from "./pages/ClientsPage";
export { ClientForm } from "./components/ClientForm";
export { ClientList } from "./components/ClientList";
export { ClientDetailsCard } from "./components/ClientDetailsCard";
export { ClientPicker } from "./components/ClientPicker";
export { partyFromClient, EMPTY_PARTY, type PickerParty } from "./utils/party";
export { ClientRiskBadge } from "./components/ClientRiskBadge";
export { ClientRiskCard } from "./components/ClientRiskCard";
export { ClientRiskPage } from "./pages/ClientRiskPage";
export { useClients } from "./hooks/useClient";
export { useClientRisk, findClientRisk, invalidateClientRisk } from "./hooks/useClientRisk";
export { clientService, clientRiskService } from "./api";
export * from "./types";
