export interface ApprovalStep {
  level: string;
  assignees: string[];
  delegatedFrom: string | null;
  decision: "APPROVED" | "REJECTED" | null;
  decidedBy: string | null;
  decidedAt: string | null;
  comment: string | null;
  /** Why the approver changed: delegation or escalation. */
  note: string | null;
  current: boolean;
}

export type RequestStatus = "PENDING_APPROVAL" | "PROVISIONING" | "ACTIVE" | "REJECTED" | "CANCELLED" | "FAILED" | "REVOKED" | "PENDING_KT";

export interface PortalRequest {
  id: string;
  catalogueId: string;
  catalogueName: string | null;
  capability: string;
  risk: string | null;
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
  expiresAt: string | null;
  opaPath: string | null;
  cmdbCiId: string | null;
  cmdbUrl: string | null;
  freshserviceServiceItemId: string | null;
  freshserviceUrl: string | null;
  directoryGroupName: string | null;
  directoryGroupDescription: string | null;
  directoryTargetUser: string | null;
  directoryRequiredKts: string[];
  lastWorkingDay: string | null;
  /** Set on requests a joiner journey raised. */
  parentRequestId: string | null;
  /** Set on requests a leaver journey revoked or cancelled. */
  closedByRequestId: string | null;
  /** The requester's last working day, when they have resigned. */
  requesterLeavingOn: string | null;
  joiner: JoinerDetails | null;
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
  /** Only for OPA configuration changes. */
  opaPath?: string;
  opaValue?: unknown;
  directoryGroupName?: string;
  directoryGroupDescription?: string;
  directoryTargetUser?: string;
  directoryRequiredKts?: string[];
  lastWorkingDay?: string;
  joiner?: JoinerDetails;
}

export interface JoinerDetails {
  startDate: string;
  jobTitle: string;
  workLocation: string;
  /** "Windows laptop" or "MacBook". */
  equipment: string;
}

export type Scope = "mine" | "approvals" | "decided" | "involved" | "lifecycle" | "all";
