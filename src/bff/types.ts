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
  /** Has left the organisation (an approved leaver request). They cannot sign in. */
  left?: boolean;
  billing: boolean;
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
}

/** GET /api/v1/bff/catalogues/{id}/details */
export interface ServiceDetails {
  catalogue: CatalogueSummary;
  servicesProvided: Capability[];
  toolsAndResources: ToolEntry[];
  integrationLinks: IntegrationLinks;
  team: { id: string; name: string; l1: string[]; l2: string[] } | null;
  people: { id: string; roles: string[]; away: boolean; left: boolean }[];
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
