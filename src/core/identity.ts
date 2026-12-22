/**
 * Display details for the sample people. The ids match OPA's data.json; OPA decides roles and
 * teams. In local mode the selected id is sent to the BFF as X-User. This is not SSO.
 */
export interface Person {
  id: string;
  name: string;
  title: string;
  teams?: string[];
  /** From GET /api/v1/people: joiner and leaver journeys decide it. */
  status?: "active" | "joining" | "leaving" | "left";
  lastWorkingDay?: string | null;
  leaverRequestId?: string | null;
  joinerRequestId?: string | null;
  joinerStatus?: string | null;
  startDate?: string | null;
}

/** Used until GET /api/v1/people answers, or if it cannot be reached. */
const fallback: Person[] = [
  { id: "hr", name: "HR Operations", title: "People Team" },
  { id: "shraddha", name: "Shraddha Srivastava", title: "Solution Engineer" },
  { id: "aman", name: "Aman", title: "Solution Engineer" },
  { id: "deepesh", name: "Deepesh", title: "Application Engineer" },
  { id: "shreya", name: "Shreya", title: "Solution Engineer" },
  { id: "manpreet", name: "Manpreet", title: "Senior Manager (L1)" },
  { id: "amit", name: "Amit", title: "CTO (L2)" },
  { id: "super_admin_1", name: "Platform Admin 1", title: "Platform Administrator" },
];

export let people: Person[] = fallback;
/** Everyone who can take over an approval: not a platform account, and still with the firm. */
export let delegationCandidates: Person[] = [];
let byId = new Map<string, Person>();

/** Replace the register with the BFF's list. Live bindings mean every import sees the new list. */
export function setPeople(list: Person[]) {
  people = list.length ? list : fallback;
  delegationCandidates = people.filter((p) => p.id !== "super_admin_1" && p.status !== "left");
  byId = new Map(people.map((p) => [p.id, p]));
}
setPeople(fallback);

/** People who can be picked as a backup owner or a KT trainer: everyone who has not left. */
export const currentPeople = (): Person[] => people.filter((p) => p.status !== "left");
export const personOf = (id: string | null | undefined): Person | undefined => (id ? byId.get(id) : undefined);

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

/** The BFF checks the saved id when the profile loads, so it is not checked here. */
export function storedIdentity(): string {
  const saved = window.localStorage.getItem(storageKey) ?? "";
  return /^[a-z][a-z0-9_]*$/.test(saved) ? saved : "";
}

export const saveIdentity = (id: string) => window.localStorage.setItem(storageKey, id);
export const clearIdentity = () => window.localStorage.removeItem(storageKey);
