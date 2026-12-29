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

/**
 * SCHEDULED: approved, waiting for its date (joiners and leavers). COMPLETED: a joiner or leaver
 * change that is done. REVOKED: access that was taken away again (expired, or the person left).
 */
export type RequestStatus = "PENDING_APPROVAL" | "SCHEDULED" | "PROVISIONING" | "ACTIVE" | "COMPLETED" | "REVOKED"
  | "REJECTED" | "CANCELLED" | "FAILED";

/** The person on a joiner or leaver request. */
export interface PersonChange {
  action: "JOIN" | "LEAVE";
  /** The joiner's new portal id, or the leaver's id. */
  id: string;
  name: string;
  title: string | null;
  /** The joiner's team id, or the leaver's teams (comma separated). */
  team: string | null;
  /** Start date or last working day (yyyy-mm-dd). */
  date: string;
  /** The leaver's L1 managers, who are told when it is done. */
  managers: string[];
}

export interface PortalRequest {
  id: string;
  catalogueId: string;
  catalogueName: string | null;
  capability: string;
  risk: string | null;
  option: string;
  requester: string;
  targetUser: string | null;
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
  details: Record<string, string>;
  lastWorkingDay: string | null;
  steps: ApprovalStep[];
  /** Set on joiner and leaver requests. */
  person: PersonChange | null;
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
  /** Only for "Onboard a joiner" (name, title, team, date) and "Offboard a leaver" (id, date). */
  person?: { id?: string; name?: string; title?: string; team?: string; date: string };
  directoryGroupName?: string;
  directoryGroupDescription?: string;
  directoryTargetUser?: string;
  directoryRequiredKts?: string[];
  targetUser?: string;
  details?: Record<string, string>;
  lastWorkingDay?: string;
}

export type Scope = "mine" | "approvals" | "decided" | "involved" | "all";
