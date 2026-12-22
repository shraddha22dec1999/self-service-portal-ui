/** A record in the people register (people-service). Only the People team and super admins see these. */
export interface PersonRecord {
  id: string;
  name: string;
  email: string | null;
  title: string;
  /** Portal team ids (OPA data.teams keys). */
  teams: string[];
  status: "JOINING" | "ACTIVE" | "LEFT" | "WITHDRAWN";
  startDate: string | null;
  leaveDate: string | null;
  /** SEED: imported at first start. PORTAL: registered here. PEOPLEHUB: from the HR system, read-only here. */
  source: "SEED" | "PORTAL" | "PEOPLEHUB";
  externalId: string | null;
  note: string | null;
  createdBy: string;
  createdAt: string;
  updatedBy: string | null;
  updatedAt: string | null;
}

export interface JoinerForm {
  id: string;
  name: string;
  email: string;
  title: string;
  teams: string[];
  startDate: string;
}

export interface TeamSummary {
  id: string;
  name: string;
  l1: string[];
  l2: string[];
}
