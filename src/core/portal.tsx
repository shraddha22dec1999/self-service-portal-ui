import { createContext, useContext } from "react";
import type { DashboardData, Profile } from "../bff/types";

export type Page =
  | "home" | "catalog" | "knowledge" | "details" | "requests" | "notifications" | "approvals" | "delegation"
  | "audit" | "create" | "analytics" | "opa" | "directory" | "profile" | "journeys";

export interface Route {
  page: Page;
  /** catalog: open this catalogue. details: show this service. */
  catalogueId?: string;
  /** catalog: highlight this capability card. */
  capabilityId?: number;
  /** requests / approvals / journeys: show this request's details. */
  requestId?: string;
}

export const MENUS: { key: Page; label: string; icon: "home" | "book" | "grid" | "info" | "file" | "bell" | "check" | "users" | "activity" | "plus" | "chart" }[] = [
  { key: "home", label: "Home", icon: "home" },
  { key: "catalog", label: "Service Catalog", icon: "grid" },
  { key: "knowledge", label: "Knowledge & learning", icon: "book" },
  { key: "details", label: "Service details", icon: "info" },
  { key: "requests", label: "My requests", icon: "file" },
  { key: "notifications", label: "Notifications", icon: "bell" },
  { key: "approvals", label: "Approval requests", icon: "check" },
  { key: "journeys", label: "People journeys", icon: "users" },
  { key: "delegation", label: "Delegating approver", icon: "users" },
  { key: "audit", label: "Activity & Audit", icon: "activity" },
  { key: "create", label: "Catalog creation", icon: "plus" },
  { key: "analytics", label: "Analytics", icon: "chart" },
  { key: "opa", label: "OPA configuration", icon: "info" },
  { key: "directory", label: "Directory groups", icon: "users" },
];

export const ROLE_LABEL: Record<string, string> = {
  employee: "Employee",
  l1: "Manager · L1 approver",
  l2: "Manager · L2 approver",
  admin: "Super admin",
};
export const ROLE_SHORT: Record<string, string> = { employee: "Employee", l1: "L1 approver", l2: "L2 approver", admin: "Super admin" };

export interface Portal {
  user: string;
  me: Profile;
  data: DashboardData;
  route: Route;
  go: (route: Route) => void;
  toast: (message: string) => void;
  /** Reload the dashboard data (catalogues, my requests, approvals, notifications). */
  reloadData: () => Promise<void>;
  /** Reload the OPA profile (role, menus, availability). */
  reloadMe: () => Promise<void>;
  canNav: (page: Page) => boolean;
}

export const PortalContext = createContext<Portal | null>(null);

export function usePortal(): Portal {
  const portal = useContext(PortalContext);
  if (!portal) throw new Error("usePortal must be used inside the portal shell");
  return portal;
}
