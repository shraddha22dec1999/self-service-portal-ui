import { request } from "../core/http";
import type { Directory } from "../core/identity";
import type { AuditView, DashboardData, OpaConfig, Profile, RequestDetails, ServiceDetails } from "./types";

/** Endpoints the BFF serves itself: the profile and screen-shaped aggregates. */
export const bffApi = {
  me: (user: string) => request<Profile>(user, "/api/v1/me"),
  /** Everyone in the portal and the teams. Needs no signed-in user (the sign-in list uses it). */
  directory: () => request<Directory>("", "/api/v1/directory"),
  dashboard: (user: string) => request<DashboardData>(user, "/api/v1/bff/dashboard"),
  requestDetails: (user: string, id: string) =>
    request<RequestDetails>(user, `/api/v1/bff/requests/${encodeURIComponent(id)}`),
  serviceDetails: (user: string, id: string) =>
    request<ServiceDetails>(user, `/api/v1/bff/catalogues/${encodeURIComponent(id)}/details`),
  audit: (user: string) => request<AuditView>(user, "/api/v1/bff/audit"),
  opa: (user: string) => request<OpaConfig>(user, "/api/v1/bff/opa"),
  setAvailability: (user: string, target: string, away: boolean) =>
    request<{ user: string; away: boolean; rerouted: number }>(user, `/api/v1/bff/availability/${encodeURIComponent(target)}`, {
      method: "PUT",
      body: { away },
    }),
};
