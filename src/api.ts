import type {
  AuditEntry,
  AuditVerification,
  CatalogueDetail,
  CatalogueSummary,
  CreateRequestInput,
  Notification,
  PortalRequest,
  ProvisioningJob,
  RequestActivity,
  ServiceDetails,
} from "./types";

const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  user: string,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const headers = new Headers({
    Accept: "application/json",
    "X-User": user,
  });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");

  const response = await fetch(`${apiBase}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  let payload: unknown;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const body =
      typeof payload === "object" && payload !== null
        ? (payload as { message?: unknown; code?: unknown })
        : undefined;
    const message =
      typeof body?.message === "string"
        ? body.message
        : typeof payload === "string" && payload
          ? payload
          : response.statusText || "The backend request failed.";
    throw new ApiError(
      response.status,
      message,
      typeof body?.code === "string" ? body.code : undefined,
    );
  }

  if (payload === undefined) {
    throw new Error("The backend returned an empty response.");
  }
  if (typeof payload === "string") {
    throw new Error("The backend returned a response that was not valid JSON.");
  }
  return payload as T;
}

export const api = {
  me: (user: string) => request<{ id: string }>(user, "/api/v1/me"),
  catalogues: (user: string) => request<CatalogueSummary[]>(user, "/api/v1/catalogues"),
  catalogue: (user: string, id: string) =>
    request<CatalogueDetail>(user, `/api/v1/catalogues/${encodeURIComponent(id)}`),
  serviceDetails: (user: string, id: string) =>
    request<ServiceDetails>(
      user,
      `/api/v1/catalogues/${encodeURIComponent(id)}/service-details`,
    ),
  requests: (user: string, scope: "mine" | "approvals") =>
    request<PortalRequest[]>(user, `/api/v1/requests?${new URLSearchParams({ scope })}`),
  request: (user: string, id: string) =>
    request<PortalRequest>(user, `/api/v1/requests/${encodeURIComponent(id)}`),
  createRequest: (user: string, input: CreateRequestInput) =>
    request<PortalRequest>(user, "/api/v1/requests", { method: "POST", body: input }),
  decide: (user: string, id: string, decision: "APPROVED" | "REJECTED", comment: string) =>
    request<PortalRequest>(user, `/api/v1/requests/${encodeURIComponent(id)}/decision`, {
      method: "POST",
      body: { decision, comment },
    }),
  delegate: (user: string, id: string, to: string) =>
    request<PortalRequest>(user, `/api/v1/requests/${encodeURIComponent(id)}/delegate`, {
      method: "POST",
      body: { to },
    }),
  cancel: (user: string, id: string) =>
    request<PortalRequest>(user, `/api/v1/requests/${encodeURIComponent(id)}/cancel`, {
      method: "POST",
    }),
  activity: (user: string, id: string) =>
    request<RequestActivity[]>(user, `/api/v1/requests/${encodeURIComponent(id)}/activity`),
  jobs: (user: string, requestId: string) =>
    request<ProvisioningJob[]>(
      user,
      `/api/v1/provisioning/jobs?${new URLSearchParams({ requestId })}`,
    ),
  retryJob: (user: string, id: number) =>
    request<ProvisioningJob>(user, `/api/v1/provisioning/jobs/${id}/retry`, {
      method: "POST",
    }),
  notifications: (user: string) => request<Notification[]>(user, "/api/v1/notifications"),
  markNotificationRead: (user: string, id: number) =>
    request<Notification>(user, `/api/v1/notifications/${id}/read`, { method: "POST" }),
  audit: (user: string) => request<AuditEntry[]>(user, "/api/v1/audit"),
  verifyAudit: (user: string) => request<AuditVerification>(user, "/api/v1/audit/verify"),
  analytics: (user: string) =>
    request<Record<string, number>>(user, "/api/v1/analytics/summary"),
};
