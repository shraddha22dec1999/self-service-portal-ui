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
