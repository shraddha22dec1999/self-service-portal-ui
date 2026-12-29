import { request } from "../../core/http";
import type { ProductGroup, ProvisioningJob } from "./types";

/** provisioning-service, through the BFF. */
export const provisioningApi = {
  productGroups: (user: string) =>
    request<ProductGroup[]>(user, "/api/v1/provisioning/product-groups"),
  retryJob: (user: string, id: number) =>
    request<ProvisioningJob>(user, `/api/v1/provisioning/jobs/${id}/retry`, { method: "POST" }),
};
