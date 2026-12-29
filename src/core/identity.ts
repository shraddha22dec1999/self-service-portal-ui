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
  /** OPA team ids, used to tailor Product request recommendations. */
  teamIds?: string[];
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
  { id: "hr", name: "HR Operations", title: "People Team" },
  { id: "shraddha", name: "Shraddha Srivastava", title: "Solution Engineer" },
  { id: "aman", name: "Aman", title: "Solution Engineer" },
  { id: "deepesh", name: "Deepesh", title: "Application Engineer" },
  { id: "shreya", name: "Shreya", title: "Solution Engineer" },
  { id: "manpreet", name: "Manpreet", title: "Senior Manager (L1)" },
  { id: "amit", name: "Amit", title: "CTO (L2)" },
  { id: "super_admin_1", name: "Platform Admin 1", title: "Platform Administrator", admin: true },
];

/** Everyone who can be picked: active people only. Updated in place by setDirectory. */
export const people: Person[] = [...seed];
/** Teams, for the joiner form. Updated in place by setDirectory. */
export const teams: Team[] = [];
/** Who can be signed in as on the demo picker. */
export const demoIdentityOptions = people;
/** Who an approval can be delegated to: active people who are not platform admins. Updated by setDirectory. */
export const delegationCandidates: Person[] = people.filter((p) => !p.admin);
/** Everyone, leavers included, so old requests and audit entries still show names. */
const byId = new Map(seed.map((p) => [p.id, p]));

/** Applies a fresh directory. Returns false when nothing changed. */
export function setDirectory(d: Directory): boolean {
  const before = JSON.stringify([people, teams, [...byId.values()]]);
  d.people.forEach((p) => byId.set(p.id, p));
  people.splice(0, people.length, ...d.people.filter((p) => !p.left));
  teams.splice(0, teams.length, ...d.teams);
  delegationCandidates.splice(0, delegationCandidates.length, ...people.filter((p) => !p.admin));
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
