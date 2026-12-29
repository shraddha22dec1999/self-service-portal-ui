export interface ProvisioningJob {
  id: number;
  requestId: string;
  connector: string;
  capability: string;
  option: string;
  status: string;
  message: string;
  createdAt: string;
  expiresAt: string | null;
}

/** A Product access group. Its owner is the group admin who approves requests for it. */
export interface ProductGroup {
  name: string;
  description: string;
  owner: string;
}

/** What the Cloud & Infrastructure cards have created. */
export interface CloudInventory {
  environments: { name: string; account: string; application: string; region: string; size: string;
    requestedBy: string; requestId: string; expiresAt: string | null }[];
  resourceGroups: { name: string; account: string; region: string; application: string; costCentre: string;
    monthlyBudget: number; requestedBy: string; requestId: string }[];
}
