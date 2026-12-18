import type { PersonChange, PortalRequest } from "./types";

/** Joiner and leaver capabilities in the Identity & Access catalogue. */
export const JOINER = "Onboard a joiner";
export const LEAVER = "Offboard a leaver";
export const lifecycleOf = (capability: string): "JOIN" | "LEAVE" | null =>
  capability === JOINER ? "JOIN" : capability === LEAVER ? "LEAVE" : null;

/** "Onboard a joiner: Priya Nair", or "Capability: option" for ordinary requests. */
export const requestTitle = (r: PortalRequest) => `${r.capability}: ${r.person ? r.person.name : r.option}`;

/** 2026-12-20 as 20 Dec 2026. */
export const dayTxt = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

/** "Starts 20 Dec 2026" or "Last day 20 Dec 2026". */
export const personDateTxt = (p: PersonChange) => `${p.action === "JOIN" ? "Starts" : "Last day"} ${dayTxt(p.date)}`;

/** Who requests can be cancelled by their requester: before approval, or approved and waiting for the date. */
export const cancellable = (r: PortalRequest) => r.status === "PENDING_APPROVAL" || r.status === "SCHEDULED";
