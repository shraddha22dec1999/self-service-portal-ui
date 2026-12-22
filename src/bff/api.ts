import { request } from "../core/http";
import type { Person } from "../core/identity";
import type { AuditView, DashboardData, JourneyKt, JourneyPlan, OpaConfig, Profile, RequestDetails, ServiceDetails } from "./types";

/** Endpoints the BFF serves itself: the profile and screen-shaped aggregates. */
export const bffApi = {
  me: (user: string) => request<Profile>(user, "/api/v1/me"),
  dashboard: (user: string) => request<DashboardData>(user, "/api/v1/bff/dashboard"),
  requestDetails: (user: string, id: string) =>
    request<RequestDetails>(user, `/api/v1/bff/requests/${encodeURIComponent(id)}`),
  serviceDetails: (user: string, id: string) =>
    request<ServiceDetails>(user, `/api/v1/bff/catalogues/${encodeURIComponent(id)}/details`),
  audit: (user: string) => request<AuditView>(user, "/api/v1/bff/audit"),
  opa: (user: string) => request<OpaConfig>(user, "/api/v1/bff/opa"),
  /** Everyone in the people register, with whether they are joining, leaving or have left. */
  people: (user: string) => request<Person[]>(user, "/api/v1/people"),
  journeyPlan: (user: string, kind: "joiner" | "leaver") =>
    request<JourneyPlan>(user, `/api/v1/bff/journey-plan?${new URLSearchParams({ kind })}`),
  completeKt: (user: string, id: string, kt: string, completed: boolean, evidence: string) =>
    request<JourneyKt>(user, `/api/v1/bff/requests/${encodeURIComponent(id)}/kts`, { method: "POST", body: { kt, completed, evidence } }),
  setAvailability: (user: string, target: string, away: boolean) =>
    request<{ user: string; away: boolean; rerouted: number }>(user, `/api/v1/bff/availability/${encodeURIComponent(target)}`, {
      method: "PUT",
      body: { away },
    }),
};
