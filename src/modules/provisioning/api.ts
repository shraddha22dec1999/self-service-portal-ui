import { request } from "../../core/http";
import type { ProvisioningJob } from "./types";

/** provisioning-service, through the BFF. */
export const provisioningApi = {
  retryJob: (user: string, id: number) =>
    request<ProvisioningJob>(user, `/api/v1/provisioning/jobs/${id}/retry`, { method: "POST" }),
};
