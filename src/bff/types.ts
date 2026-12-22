import type { AuditEntry, AuditVerification } from "../modules/audit/types";
import type { Billing, Capability, Catalogue, CatalogueSummary, IntegrationLinks, ToolEntry } from "../modules/catalogue/types";
import type { Notification } from "../modules/notification/types";
import type { ProvisioningJob } from "../modules/provisioning/types";
import type { PortalRequest } from "../modules/request/types";

export type Role = "employee" | "l1" | "l2" | "admin";

/** GET /api/v1/me: who is signed in, and what OPA says about them. */
export interface Profile {
  id: string;
  known: boolean;
  role: Role;
  teams: string[];
  team_ids: string[];
  catalogue_teams: { id: string; name: string; l1: string[]; l2: string[] }[];
  l1: string[];
  l2: string[];
  /** Who will be asked at each step right now, after escalation for approvers who are away. */
  approvers: { L1: string[]; L2: string[] };
  approver_for: string[];
  menus: string[];
  away: boolean;
  billing: boolean;
  /** In the People team: sees every joiner and leaver journey. */
  hr?: boolean;
  /** From the people register (people-service, published to OPA). */
  person?: { name: string; title: string; status: string; teams?: string[]; startDate?: string };
  /** From the person's joiner and leaver journeys. "left" means their access has ended. */
  employment: "active" | "joining" | "leaving" | "left";
  lastWorkingDay: string | null;
}

/** GET /api/v1/bff/dashboard */
export interface DashboardData {
  generatedAt: string;
  catalogues: Catalogue[];
  mine: PortalRequest[];
  approvals: PortalRequest[];
  notifications: Notification[];
}

/** GET /api/v1/bff/requests/{id} */
export interface RequestDetails {
  request: PortalRequest;
  activity: AuditEntry[];
  jobs: ProvisioningJob[];
  catalogue: CatalogueSummary | null;
  requesterTeams: string[];
  /** OPA's "revoke" rule for this user: HR, the requester's own L1 or L2, or a super admin, on a leaver journey. */
  canRevoke: boolean;
  /** Only for joiner and leaver journeys. */
  journey?: JourneyView;
}

export interface JourneyKt {
  name: string;
  attendee: string;
  trainer: string;
  dueDate: string;
  kind: "ONBOARDING" | "HANDOVER";
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  evidence: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
  /** OPA's complete_kt rule: the trainer, the attendee's managers, the People team or a super admin. */
  canComplete: boolean;
}

/** What a journey did: requests it raised (joiner), requests it closed (leaver), and its KTs. */
export interface JourneyView {
  raised: PortalRequest[];
  closed: PortalRequest[];
  kts: JourneyKt[];
}

/** GET /api/v1/bff/journey-plan: what a journey will do for the signed-in person. */
export interface JourneyPlan {
  teams: string[];
  access: { catalogue: string; capability: string; option: string; group?: string; choice?: string }[];
  kts: { name: string; trainer: string; day: number }[];
}

/** GET /api/v1/bff/catalogues/{id}/details */
export interface ServiceDetails {
  catalogue: CatalogueSummary;
  servicesProvided: Capability[];
  toolsAndResources: ToolEntry[];
  integrationLinks: IntegrationLinks;
  team: { id: string; name: string; l1: string[]; l2: string[] } | null;
  people: { id: string; roles: string[]; away: boolean }[];
  superAdmins: string[];
  billingAllowed: boolean;
  billing: Billing | null;
}

export interface OpaTeam {
  name: string;
  l1: string[];
  l2: string[];
  members: string[];
}

/** GET /api/v1/bff/opa: what OPA holds today. */
export interface OpaConfig {
  platform: { super_admins: string[]; inactive: string[]; billing?: string[] };
  teams: Record<string, OpaTeam>;
  catalogs: Record<string, { team?: string; creator?: string; visible_to: string[] }>;
  nav: Record<string, string[]>;
  catalogueNames: Record<string, string>;
}

/** GET /api/v1/bff/audit */
export interface AuditView {
  scope: "all" | "mine";
  entries: AuditEntry[];
  verification: AuditVerification;
}
