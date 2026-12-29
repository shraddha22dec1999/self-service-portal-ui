import { request } from "../../core/http";
import type { ProvisioningJob } from "../provisioning/types";
import type { CreateRequestInput, PortalRequest, Scope } from "./types";

/** request-service, through the BFF. */
export const requestApi = {
  list: (user: string, scope: Scope) =>
    request<PortalRequest[]>(user, `/api/v1/requests?${new URLSearchParams({ scope })}`),
  repositories: (user: string) =>
    request<{ repositories: string[]; max: number }>(user, "/api/v1/requests/repositories"),
  create: (user: string, input: CreateRequestInput) =>
    request<PortalRequest>(user, "/api/v1/requests", { method: "POST", body: input }),
  decide: (user: string, id: string, decision: "APPROVED" | "REJECTED", comment: string) =>
    request<PortalRequest>(user, `/api/v1/requests/${encodeURIComponent(id)}/decision`, { method: "POST", body: { decision, comment } }),
  delegate: (user: string, id: string, to: string) =>
    request<PortalRequest>(user, `/api/v1/requests/${encodeURIComponent(id)}/delegate`, { method: "POST", body: { to } }),
  cancel: (user: string, id: string) =>
    request<PortalRequest>(user, `/api/v1/requests/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
  revokeLeaver: (user: string, id: string) =>
    request<ProvisioningJob>(user, `/api/v1/bff/requests/${encodeURIComponent(id)}/revoke`, { method: "POST" }),
};
