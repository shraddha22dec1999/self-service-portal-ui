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
