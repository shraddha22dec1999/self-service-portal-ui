import { request } from "../../core/http";
import type { CatalogueSummary, Capability, CreateCapabilityInput, CreateCatalogueInput } from "./types";

/** catalog-service, through the BFF. */
export const catalogueApi = {
  create: (user: string, input: CreateCatalogueInput) =>
    request<CatalogueSummary>(user, "/api/v1/catalogues", { method: "POST", body: input }),
  addCapability: (user: string, id: string, input: CreateCapabilityInput) =>
    request<Capability>(user, `/api/v1/catalogues/${encodeURIComponent(id)}/capabilities`, { method: "POST", body: input }),
};
