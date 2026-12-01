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
  risk: "Low" | "Medium" | "High";
  description: string;
  options: string[];
}

export interface CatalogueDetail {
  catalogue: CatalogueSummary;
  capabilities: Capability[];
}

export interface ToolEntry {
  name: string;
  tool: string;
  category: string;
  url: string;
  description: string;
}

export interface ServiceDetails {
  catalogue: CatalogueSummary;
  servicesProvided: Capability[];
  toolsAndResources: ToolEntry[];
}

export interface ApprovalStep {
  level: string;
  assignees: string[];
  delegatedFrom: string | null;
  decision: "APPROVED" | "REJECTED" | null;
  decidedBy: string | null;
  decidedAt: string | null;
  comment: string | null;
  current: boolean;
}

export type RequestStatus =
  | "PENDING_APPROVAL"
  | "PROVISIONING"
  | "ACTIVE"
  | "REJECTED"
  | "CANCELLED"
  | "FAILED";

export interface PortalRequest {
  id: string;
  catalogueId: string;
  capability: string;
  option: string;
  requester: string;
  backupOwner: string;
  justification: string;
  permanent: boolean;
  months: number;
  days: number;
  status: RequestStatus;
  createdAt: string;
  decidedAt: string | null;
  opaPath: string | null;
  steps: ApprovalStep[];
}

export interface CreateRequestInput {
  catalogueId: string;
  capability: string;
  option: string;
  justification: string;
  backupOwner: string;
  permanent: boolean;
  months: number;
  days: number;
}

export interface AuditEntry {
  seq: number;
  time: string;
  actor: string;
  action: string;
  requestId: string | null;
  message: string;
  prevHash: string;
  hash: string;
}

export interface AuditVerification {
  intact: boolean;
  firstBrokenSeq?: number;
}

export interface Notification {
  id: number;
  subject: string;
  body: string;
  createdAt: string;
  read: boolean;
}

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

export interface RequestActivity {
  seq: number;
  time: string;
  actor: string;
  action: string;
  requestId: string | null;
  message: string;
}
