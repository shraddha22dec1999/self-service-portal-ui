/**
 * Display details for the people in the portal. The list comes from the BFF's /api/v1/directory
 * (OPA data), so it changes as joiners and leavers are approved; the seed below is only shown
 * until the first answer arrives. OPA decides roles and teams. In local mode the selected id is
 * sent to the BFF as X-User. This is not SSO.
 */
export interface Person {
  id: string;
  name: string;
  title: string;
  /** A platform administrator (super admin). */
  admin?: boolean;
  /** Has left: kept for display names in history, never offered in lists. */
  left?: boolean;
}

export interface Team {
  id: string;
  name: string;
}

/** GET /api/v1/directory */
export interface Directory {
  people: Person[];
  teams: Team[];
}

const seed: Person[] = [
  { id: "shraddha", name: "Shraddha Srivastava", title: "Solution Engineer" },
  { id: "aman", name: "Aman", title: "Solution Engineer" },
  { id: "deepesh", name: "Deepesh", title: "Software Engineer" },
  { id: "shreya", name: "Shreya", title: "Solution Engineer" },
  { id: "sol_engg_lead", name: "Sol Engg Lead", title: "Engineering Lead" },
  { id: "manpreet", name: "Manpreet", title: "Senior Manager (L1)" },
  { id: "amit", name: "Amit", title: "CTO (L2)" },
  { id: "super_admin_1", name: "Platform Admin 1", title: "Platform Administrator", admin: true },
  { id: "super_admin_2", name: "Platform Admin 2", title: "Platform Administrator", admin: true },
];

/** Everyone who can be picked: active people only. Updated in place by setDirectory. */
export const people: Person[] = [...seed];
/** Teams, for the joiner form. Updated in place by setDirectory. */
export const teams: Team[] = [];
/** Everyone, leavers included, so old requests and audit entries still show names. */
const byId = new Map(seed.map((p) => [p.id, p]));

/** Applies a fresh directory. Returns false when nothing changed. */
export function setDirectory(d: Directory): boolean {
  const before = JSON.stringify([people, teams, [...byId.values()]]);
  d.people.forEach((p) => byId.set(p.id, p));
  people.splice(0, people.length, ...d.people.filter((p) => !p.left));
  teams.splice(0, teams.length, ...d.teams);
  return JSON.stringify([people, teams, [...byId.values()]]) !== before;
}

export const hasLeft = (id: string): boolean => Boolean(byId.get(id)?.left);

export const displayUser = (id: string | null | undefined): string => (id ? byId.get(id)?.name ?? id : "");
export const displayUsers = (ids: string[]): string => ids.map(displayUser).join(", ");
export const titleOf = (id: string): string => byId.get(id)?.title ?? "";
export const isPerson = (id: string): boolean => byId.has(id);

export function initials(id: string): string {
  return displayUser(id)
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** Replace known ids in free text (audit messages, step notes) with display names. */
export function humanize(text: string | null | undefined): string {
  if (!text) return "";
  return text.replace(/\b[a-z][a-z0-9_]*\b/g, (word) => byId.get(word)?.name ?? word);
}

const storageKey = "self-service-portal.identity";

/** The saved sign-in. OPA checks it is still an active employee when the portal loads. */
export function storedIdentity(): string {
  return window.localStorage.getItem(storageKey) ?? "";
}

export const saveIdentity = (id: string) => window.localStorage.setItem(storageKey, id);
export const clearIdentity = () => window.localStorage.removeItem(storageKey);
