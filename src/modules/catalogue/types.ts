export type Risk = "Low" | "Medium" | "High";

export interface CatalogueSummary {
  id: string;
  name: string;
  department: string;
  businessUnit: string;
  creator: string;
  l1: string;
  l2: string;
  description: string;
  visibleTo: string[];
  capabilityCount: number;
}

export interface Capability {
  id: number;
  name: string;
  risk: Risk;
  description: string;
  options: string[];
}

/** A catalogue with its capability cards, as the BFF returns it for the grid and search. */
export interface Catalogue extends CatalogueSummary {
  capabilities: Capability[];
}

export interface ToolEntry {
  name: string;
  tool: string;
  category: string;
  url: string;
  description: string;
}

export interface CreateCatalogueInput {
  name: string;
  department: string;
  businessUnit: string;
  l1: string;
  l2: string;
  description: string;
}

export interface CreateCapabilityInput {
  name: string;
  risk: Risk;
  description: string;
  options: string[];
}

export interface Billing {
  costCentre: string;
  monthlyBudget: number;
  contact: string;
  lastSixMonths: { month: string; amount: number }[];
  thisMonthByCapability: { capability: string; amount: number }[];
}

/** The catalogue that holds OPA configuration changes (seeded by catalog-service). */
export const GOVERNANCE_CATALOGUE = "gov_catalogue";
export const OPA_CAPABILITY = "OPA Configurations";
