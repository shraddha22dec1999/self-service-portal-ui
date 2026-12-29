import { request } from "../../core/http";
import type { KnowledgeTransfer } from "../directory/api";

/** Whether the signed-in person has confirmed reading the portal KT document. */
export const portalKtApi = {
  status: (user: string) => request<KnowledgeTransfer>(user, "/api/v1/provisioning/portal-kt"),
  confirm: (user: string) =>
    request<KnowledgeTransfer>(user, "/api/v1/provisioning/portal-kt/confirmation", { method: "POST" }),
};
