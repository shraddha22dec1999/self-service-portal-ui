import { request } from "../../core/http";
import type { CloudInventory, ProductGroup, ProvisioningJob } from "./types";

/** provisioning-service, through the BFF. */
export const provisioningApi = {
  productGroups: (user: string) =>
    request<ProductGroup[]>(user, "/api/v1/provisioning/product-groups"),
  cloud: (user: string) =>
    request<CloudInventory>(user, "/api/v1/provisioning/cloud"),
  retryJob: (user: string, id: number) =>
    request<ProvisioningJob>(user, `/api/v1/provisioning/jobs/${id}/retry`, { method: "POST" }),
};
