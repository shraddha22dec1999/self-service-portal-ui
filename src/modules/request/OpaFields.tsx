import type { OpaConfig } from "../../bff/types";
import { FieldError } from "../../core/ui";
import { displayUser, displayUsers, people } from "../../core/identity";
import { MENUS, ROLE_SHORT } from "../../core/portal";

/** The five kinds of OPA change, in the order of the "OPA Configurations" card's options. */
export type OpaKind = "vis" | "team" | "nav" | "teamedit" | "admin";
export const OPA_KINDS: OpaKind[] = ["vis", "team", "nav", "teamedit", "admin"];

export interface OpaForm {
  kind: OpaKind;
  catalog: string;
  teams: string[];
  menu: string;
  roles: string[];
  teamId: string;
  teamName: string;
  l1: string;
  l2: string;
  members: string;
  adminAction: "grant" | "revoke";
  person: string;
}

export function initialOpaForm(kind: OpaKind, config: OpaConfig, pick?: string): OpaForm {
  const catalogIds = Object.keys(config.catalogs);
  const teamIds = Object.keys(config.teams);
  const catalog = kind === "vis" && pick ? pick : catalogIds[0] ?? "";
  const menu = kind === "nav" && pick ? pick : "approvals";
  const teamId = kind === "teamedit" && pick ? pick : teamIds[0] ?? "";
  const team = config.teams[teamId];
  return {
    kind,
    catalog,
    teams: [...(config.catalogs[catalog]?.visible_to ?? [])],
    menu,
    roles: [...(config.nav[menu] ?? [])],
    teamId,
    teamName: "",
    l1: kind === "teamedit" && team ? displayUsers(team.l1) : "",
    l2: kind === "teamedit" && team ? displayUsers(team.l2) : "",
    members: kind === "teamedit" && team ? displayUsers(team.members) : "",
    adminAction: "grant",
    person: "",
  };
}

/** Names or ids, comma separated, to ids. Unknown entries are returned in `unknown`. */
function parsePeople(text: string): { ids: string[]; unknown: string[] } {
  const ids: string[] = [];
  const unknown: string[] = [];
  text.split(",").map((x) => x.trim()).filter(Boolean).forEach((entry) => {
    const p = people.find((x) => x.id === entry || x.name.toLowerCase() === entry.toLowerCase());
    if (p) ids.push(p.id);
    else unknown.push(entry);
  });
  return { ids, unknown };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/** Turn the form into the OPA data path and value the request carries, or field errors. */
export function buildOpaChange(f: OpaForm, config: OpaConfig):
  { errors: Record<string, string> } | { path: string; value: unknown; summary: string } {
  const errors: Record<string, string> = {};
  if (f.kind === "vis") {
    if (!f.teams.length) errors.teams = "Choose at least one team.";
    else if (same(f.teams, config.catalogs[f.catalog]?.visible_to ?? [])) errors.teams = "This is the same as the current setting.";
    if (Object.keys(errors).length) return { errors };
    return {
      path: `catalogs/${f.catalog}/visible_to`,
      value: f.teams,
      summary: `Make ${config.catalogueNames[f.catalog] ?? f.catalog} visible to ${f.teams.join(", ")}`,
    };
  }
  if (f.kind === "nav") {
    if (same(f.roles, config.nav[f.menu] ?? [])) errors.roles = "This is the same as the current setting.";
    if (Object.keys(errors).length) return { errors };
    return { path: `nav/${f.menu}`, value: f.roles, summary: `Change who sees the ${f.menu} menu` };
  }
  if (f.kind === "admin") {
    const p = parsePeople(f.person);
    const who = p.ids[0];
    const admins = config.platform.super_admins;
    if (!f.person.trim()) errors.person = "Choose a person.";
    else if (!who) errors.person = "Pick a name from the employee list.";
    else if (f.adminAction === "grant" && admins.includes(who)) errors.person = `${displayUser(who)} is already a super admin.`;
    else if (f.adminAction === "revoke" && !admins.includes(who)) errors.person = `${displayUser(who)} is not a super admin.`;
    else if (f.adminAction === "revoke" && admins.length < 2) errors.person = "There must always be at least one super admin.";
    if (Object.keys(errors).length || !who) return { errors };
    const next = f.adminAction === "grant" ? [...admins, who] : admins.filter((a) => a !== who);
    return {
      path: "platform/super_admins",
      value: next,
      summary: `${f.adminAction === "grant" ? "Make" : "Remove"} ${displayUser(who)} ${f.adminAction === "grant" ? "a super admin" : "as super admin"}`,
    };
  }
  // team or teamedit
  const l1 = parsePeople(f.l1), l2 = parsePeople(f.l2), members = parsePeople(f.members);
  if (f.kind === "team") {
    if (!f.teamName.trim()) errors.teamName = "Team name is mandatory.";
    else if (Object.values(config.teams).some((t) => t.name.toLowerCase() === f.teamName.trim().toLowerCase())
      || config.teams[slug(f.teamName)]) errors.teamName = "A team with this name is already registered.";
  }
  if (!l1.ids.length && !l1.unknown.length) errors.l1 = "At least one L1 approver is required.";
  else if (l1.unknown.length) errors.l1 = "Not in the employee list: " + l1.unknown.join(", ");
  if (!l2.ids.length && !l2.unknown.length) errors.l2 = "At least one L2 approver is required.";
  else if (l2.unknown.length) errors.l2 = "Not in the employee list: " + l2.unknown.join(", ");
  else if (l2.ids.some((x) => l1.ids.includes(x))) errors.l2 = "Someone cannot be in both L1 and L2.";
  if (!members.ids.length && !members.unknown.length) errors.members = "At least one member is required.";
  else if (members.unknown.length) errors.members = "Not in the employee list: " + members.unknown.join(", ");
  else if (members.ids.some((x) => l1.ids.includes(x))) errors.members = "A member cannot be their own L1.";
  const existing = config.teams[f.teamId];
  if (f.kind === "teamedit" && !Object.keys(errors).length && existing
    && same(existing.l1, l1.ids) && same(existing.l2, l2.ids) && same(existing.members, members.ids)) {
    errors.members = "This is the same as the current setting.";
  }
  if (Object.keys(errors).length) return { errors };
  const name = f.kind === "team" ? f.teamName.trim() : existing?.name ?? f.teamId;
  const id = f.kind === "team" ? slug(name) : f.teamId;
  return {
    path: `teams/${id}`,
    value: { name, l1: l1.ids, l2: l2.ids, members: members.ids },
    summary: `${f.kind === "team" ? "Register" : "Update"} team ${name}`,
  };
}

export function OpaFields({ form, config, errors, onChange }: {
  form: OpaForm;
  config: OpaConfig;
  errors: Record<string, string>;
  onChange: (next: OpaForm) => void;
}) {
  const set = (patch: Partial<OpaForm>) => onChange({ ...form, ...patch });
  const teamNames = ["All teams", ...Object.values(config.teams).map((t) => t.name)];
  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  if (form.kind === "vis") {
    return (
      <>
        <label className="f" htmlFor="oc">Catalogue <i>*</i></label>
        <select className="fld" id="oc" value={form.catalog}
          onChange={(e) => set({ catalog: e.target.value, teams: [...(config.catalogs[e.target.value]?.visible_to ?? [])] })}>
          {Object.keys(config.catalogs).map((id) => <option key={id} value={id}>{config.catalogueNames[id] ?? id}</option>)}
        </select>
        <div className="hint">Visible now to: <b>{(config.catalogs[form.catalog]?.visible_to ?? []).join(", ") || "creator, approvers and super admins only"}</b></div>
        <label className="f">Should be visible to <i>*</i></label>
        <div className="chks">
          {teamNames.map((t) => (
            <label className="chk" key={t}>
              <input type="checkbox" checked={form.teams.includes(t)} onChange={() => set({ teams: toggle(form.teams, t) })} />{t}
            </label>
          ))}
        </div>
        <FieldError text={errors.teams} />
        <div className="hint">Creators and super admins always see it.</div>
      </>
    );
  }
  if (form.kind === "nav") {
    return (
      <>
        <label className="f" htmlFor="om">Menu <i>*</i></label>
        <select className="fld" id="om" value={form.menu}
          onChange={(e) => set({ menu: e.target.value, roles: [...(config.nav[e.target.value] ?? [])] })}>
          {MENUS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
        <div className="hint">Visible now to: <b>{(config.nav[form.menu] ?? []).map((r) => ROLE_SHORT[r] + "s").join(", ") || "super admins only"}</b></div>
        <label className="f">Should be visible to <i>*</i></label>
        <div className="chks">
          {["employee", "l1", "l2"].map((r) => (
            <label className="chk" key={r}>
              <input type="checkbox" checked={form.roles.includes(r)} onChange={() => set({ roles: toggle(form.roles, r) })} />{ROLE_SHORT[r]}s
            </label>
          ))}
        </div>
        <FieldError text={errors.roles} />
        <div className="hint">Super admins always see every menu.</div>
      </>
    );
  }
  if (form.kind === "admin") {
    return (
      <>
        <label className="f" htmlFor="aa">Action <i>*</i></label>
        <select className="fld" id="aa" value={form.adminAction} onChange={(e) => set({ adminAction: e.target.value as "grant" | "revoke" })}>
          <option value="grant">Make a super admin</option>
          <option value="revoke">Remove a super admin</option>
        </select>
        <label className="f" htmlFor="ap">Person <i>*</i></label>
        <input className="fld" id="ap" list="opa-people" value={form.person} onChange={(e) => set({ person: e.target.value })} placeholder="Type a name" autoComplete="off" />
        <datalist id="opa-people">{people.map((p) => <option key={p.id} value={p.name} />)}</datalist>
        <FieldError text={errors.person} />
        <div className="hint">Super admins now: <b>{displayUsers(config.platform.super_admins)}</b>. Super admins have access to everything.</div>
      </>
    );
  }
  return (
    <>
      {form.kind === "team" ? (
        <>
          <label className="f" htmlFor="tn">Team name <i>*</i></label>
          <input className="fld" id="tn" value={form.teamName} onChange={(e) => set({ teamName: e.target.value })} placeholder="e.g. Data Engineering" />
          <FieldError text={errors.teamName} />
        </>
      ) : (
        <>
          <label className="f" htmlFor="te">Team <i>*</i></label>
          <select className="fld" id="te" value={form.teamId} onChange={(e) => {
            const t = config.teams[e.target.value];
            set({ teamId: e.target.value, l1: displayUsers(t?.l1 ?? []), l2: displayUsers(t?.l2 ?? []), members: displayUsers(t?.members ?? []) });
          }}>
            {Object.entries(config.teams).map(([id, t]) => <option key={id} value={id}>{t.name}</option>)}
          </select>
        </>
      )}
      <label className="f" htmlFor="tl1">L1 approvers <i>*</i></label>
      <input className="fld" id="tl1" value={form.l1} onChange={(e) => set({ l1: e.target.value })} placeholder="Names, comma separated" />
      <FieldError text={errors.l1} />
      <label className="f" htmlFor="tl2">L2 approvers <i>*</i></label>
      <input className="fld" id="tl2" value={form.l2} onChange={(e) => set({ l2: e.target.value })} placeholder="Names, comma separated" />
      <FieldError text={errors.l2} />
      <label className="f" htmlFor="tm">Members <i>*</i></label>
      <input className="fld" id="tm" value={form.members} onChange={(e) => set({ members: e.target.value })} placeholder="Names, comma separated" />
      <FieldError text={errors.members} />
      <div className="hint">
        {form.kind === "teamedit" ? "The boxes show what OPA holds now. Edit them to the list you want." : "Each is an array in OPA."}
        {" "}Use names from the employee list. Super admins are global and are not part of a team.
      </div>
    </>
  );
}
