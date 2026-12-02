/** The only way the UI talks to the backend: every call goes to the BFF (self-service-portal). */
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

export async function request<T>(
  user: string,
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json", "X-User": user });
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
    throw new ApiError(response.status, message, typeof body?.code === "string" ? body.code : undefined);
  }
  if (payload === undefined) throw new Error("The backend returned an empty response.");
  if (typeof payload === "string") throw new Error("The backend returned a response that was not valid JSON.");
  return payload as T;
}
