import { request } from "../../core/http";
import type { JoinerForm, PersonRecord, TeamSummary } from "./types";

/** people-service, through the BFF. Registering and changing joiners is for the People team and super admins (OPA). */
export const peopleApi = {
  records: (user: string, status?: string) =>
    request<PersonRecord[]>(user, `/api/v1/people/records${status ? `?${new URLSearchParams({ status })}` : ""}`),
  register: (user: string, form: JoinerForm) =>
    request<PersonRecord>(user, "/api/v1/people/joiners", { method: "POST", body: form }),
  update: (user: string, id: string, form: JoinerForm) =>
    request<PersonRecord>(user, `/api/v1/people/joiners/${encodeURIComponent(id)}`, { method: "PUT", body: form }),
  withdraw: (user: string, id: string, reason: string) =>
    request<PersonRecord>(user, `/api/v1/people/joiners/${encodeURIComponent(id)}/withdraw`, { method: "POST", body: { reason } }),
  teams: (user: string) => request<TeamSummary[]>(user, "/api/v1/bff/teams"),
};
