import { useState } from "react";
import { bffApi } from "../bff/api";
import { expTxt, fmt } from "../core/format";
import { displayUser, displayUsers, humanize, initials, people, titleOf } from "../core/identity";
import { MENUS, ROLE_LABEL, ROLE_SHORT, usePortal } from "../core/portal";
import { Brand, ErrorNote, Loading, useLoad } from "../core/ui";
import type { Capability } from "../modules/catalogue/types";
import { GOVERNANCE_CATALOGUE, OPA_CAPABILITY } from "../modules/catalogue/types";
import { type OpaKind } from "../modules/request/OpaFields";
import { RequestModal } from "../modules/request/RequestModal";
import { requestTitle } from "../modules/request/lifecycle";
import { requestApi } from "../modules/request/api";

/**
 * Sign-in. In production the BFF checks an SSO (OIDC) token. Locally there is no identity
 * provider, so the demo picker chooses which sample person the BFF sees as X-User.
 */
export function Login({ onSignIn, busy, error, demoLimited }: {
  onSignIn: (id: string) => void;
  busy: boolean;
  error: string;
  demoLimited: boolean;
}) {
  const [picked, setId] = useState("");
  // The list comes from the directory and can change (joiners, leavers): fall back to the first person.
  const id = people.some((p) => p.id === picked) ? picked : people[0]?.id ?? "";
  return (
    <div className="login">
      <aside className="lp">
        <div><Brand size={46} /></div>
        <div>
          <h1>Everything you need, all in one place.</h1>
          <p className="hl">Your workplace services, made simple.</p>
          <ul>
            <li>Request access, get it approved, and have it provisioned automatically</li>
            <li>Every action is recorded in a tamper-evident audit trail</li>
            <li>What you see is decided by policy (OPA), not by hand</li>
          </ul>
        </div>
        <div>
          <div className="mut" style={{ color: "#8d8d8d", fontSize: 12 }}>Internal use only</div>
          {demoLimited && (
            <p className="demo-limited login-demo" role="status">
              Free demo: audit and notifications are off (no Kafka). Data may reset after idle restarts.
            </p>
          )}
        </div>
      </aside>
      <main className="lc">
        <div className="lbox">
          <h2>{demoLimited ? "Protected demo" : "Choose a demo identity"}</h2>
          <p className="mut">
            {demoLimited
              ? "The browser will ask for the shared demo password before opening the portal."
              : "Select a sample identity to preview the role-based portal."}
          </p>
          <button className="btn" disabled={busy || !id} onClick={() => onSignIn(id)}>
            {busy ? <><span className="spin" /> Signing in...</> : "Continue"}
          </button>
          {error && <div className="err" role="alert">{error}</div>}
          <div className="or">Select a demo identity</div>
          <select className="fld" value={id} onChange={(e) => setId(e.target.value)} aria-label="Demo identity">
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.title}</option>)}
          </select>
          <p className="fine">The selected sample identity is sent to the BFF as X-User; this identity picker is not single sign-on. OPA decides your role, the catalogues you see and the menus you get.</p>
        </div>
      </main>
    </div>
  );
}

function whyRole(role: string) {
  return role === "admin" ? "Listed in platform.super_admins in OPA. Super admins see every menu and can do every operation."
    : role === "l2" ? "Listed as an L2 approver of a team in OPA."
    : role === "l1" ? "Listed as an L1 approver of a team in OPA."
    : "A team member in OPA. Approver menus stay hidden until OPA lists you as an approver or a request is delegated to you.";
}

export function ProfilePage() {
  const { user, me, data, canNav } = usePortal();
  const audit = useLoad(() => bffApi.audit(user), [data]);
  const opa = useLoad(() => (me.role === "admin" ? bffApi.opa(user) : Promise.resolve(null)), [me.role]);
  const active = data.mine.filter((r) => r.requester === me.id && r.status === "ACTIVE");
  const recent = (audit.data?.entries ?? []).filter((e) => e.actor === me.id || audit.data?.scope === "mine").slice(-5).reverse();

  return (
    <>
      <div className="ph"><div><h1>Profile</h1><p className="lead">Your identity comes from sign-in. Your role and menus come from OPA.</p></div></div>
      <div className="pg">
        <div>
          <div className="pc">
            <div className="brand" style={{ marginBottom: 18 }}>
              <div className="av big">{initials(me.id)}</div>
              <div><h2>{displayUser(me.id)}</h2><div className="sub">{titleOf(me.id)}</div>
                <div style={{ marginTop: 6 }}><span className="badge ink">{ROLE_LABEL[me.role]}</span></div></div>
            </div>
            <dl className="kv">
              <dt>Identity</dt><dd className="mono">{me.id}</dd>
              <dt>Sign-in</dt><dd>Local demo identity (X-User). Single sign-on (OIDC) is checked by the BFF when enabled.</dd>
              <dt>Team</dt><dd>{me.teams.join(", ") || "None"}</dd>
              {me.role === "employee" ? (
                <><dt>L1 approver</dt><dd>{displayUsers(me.l1) || "None"}</dd><dt>L2 approver</dt><dd>{displayUsers(me.l2) || "None"}</dd></>
              ) : (
                <><dt>{me.role === "admin" ? "Scope" : "Approver for"}</dt><dd>{me.role === "admin" ? "All teams (global)" : me.approver_for.join(", ") || "None"}</dd></>
              )}
              <dt>Why this role</dt><dd>{whyRole(me.role)}</dd>
            </dl>
            {(me.role === "l1" || me.role === "l2") && (
              <p className="hint" style={{ marginTop: 14 }}>You are {me.away ? "away: your pending approvals are escalated" : "available for approvals"}. Change it on the Delegating approver page.</p>
            )}
          </div>
          <div className="pc"><h3>My active access</h3>
            {active.length ? (
              <div className="tw"><table>
                <thead><tr><th>Access</th><th>Expires</th></tr></thead>
                <tbody>{active.map((r) => (
                  <tr key={r.id}><td>{requestTitle(r)}<br /><span className="mut">{r.id}</span></td>
                    <td>{expTxt({ permanent: r.permanent, months: r.months, days: r.days }, r.decidedAt)}</td></tr>
                ))}</tbody>
              </table></div>
            ) : <p className="mut">No active access yet.</p>}
          </div>
        </div>
        <div>
          <div className="pc"><h3>Menus decided by OPA</h3>
            <div className="tw"><table>
              <thead><tr><th>Menu</th><th>You</th></tr></thead>
              <tbody>{MENUS.map((m) => (
                <tr key={m.key}><td>{m.label}</td><td>{canNav(m.key) ? <span className="badge ok">Visible</span> : <span className="badge gray">Hidden</span>}</td></tr>
              ))}</tbody>
            </table></div>
            <p className="hint">Approval requests and Delegating approver also appear when a request is waiting for you.</p>
          </div>
          <div className="pc"><h3>Recent activity</h3>
            {audit.error ? <ErrorNote message={audit.error} /> : !audit.data ? <Loading /> : recent.length ? recent.map((e) => (
              <div key={e.seq} style={{ padding: "8px 0", borderBottom: "1px solid #EFEDE9" }}>
                <span className="mono mut">{fmt(e.time)}</span><br />{displayUser(e.actor)}: {humanize(e.message)}
              </div>
            )) : <p className="mut">Nothing yet.</p>}
          </div>
          {me.role === "admin" && opa.data && (
            <div className="pc"><details><summary>OPA data (live)</summary>
              <pre>{JSON.stringify({ platform: opa.data.platform, nav: opa.data.nav, catalogs: opa.data.catalogs, teams: opa.data.teams }, null, 2)}</pre>
            </details></div>
          )}
        </div>
      </div>
    </>
  );
}

/** What OPA holds today. Each change is raised as an "OPA Configurations" request and published once approved. */
export function OpaConfigPage() {
  const { user, data, go } = usePortal();
  const config = useLoad(() => bffApi.opa(user), [data]);
  const involved = useLoad(() => requestApi.list(user, "involved"), [data]);
  const [edit, setEdit] = useState<{ kind: OpaKind; pick?: string } | null>(null);

  if (config.error) return <ErrorNote message={config.error} onRetry={config.reload} />;
  if (!config.data) return <Loading message="Loading OPA data…" />;
  const c = config.data;
  const pending = (involved.data ?? []).filter((r) => r.opaPath && r.status === "PENDING_APPROVAL");
  const govCatalogue = data.catalogues.find((x) => x.id === GOVERNANCE_CATALOGUE);
  const opaCard: Capability | undefined = govCatalogue?.capabilities.find((x) => x.name === OPA_CAPABILITY);
  const kinds: OpaKind[] = ["vis", "team", "nav", "teamedit", "admin"];
  const button = (kind: OpaKind, pick?: string, label = "Change") => (
    <button className="btn ghost sm" disabled={!opaCard} onClick={() => setEdit({ kind, pick })}>{label}</button>
  );

  return (
    <>
      <div className="ph">
        <div><h1>OPA configuration</h1><p className="lead">This is what OPA holds today. Use the buttons to change it. Each change becomes a request that your approvers decide, and it is published to OPA automatically once approved. Nobody edits the JSON by hand.</p></div>
        <div>{button("team", undefined, "Register a team")}</div>
      </div>
      {!opaCard && <ErrorNote message="The Platform Governance catalogue is not visible to you, so changes cannot be raised from here." />}
      {pending.length > 0 && (
        <div className="note" style={{ marginBottom: 18 }}>
          <b>{pending.length} OPA change{pending.length > 1 ? "s" : ""} waiting for approval:</b>{" "}
          {pending.map((r, i) => <span key={r.id}>{i > 0 && " · "}{r.id} <button className="lnk" onClick={() => go({ page: "requests", requestId: r.id })}>View details</button></span>)}
        </div>
      )}
      <div className="pc"><h3>Catalogue visibility</h3><div className="tw"><table>
        <thead><tr><th>Catalogue</th><th>Visible to</th><th></th></tr></thead>
        <tbody>{Object.entries(c.catalogs).map(([id, cat]) => (
          <tr key={id}><td><b>{c.catalogueNames[id] ?? id}</b></td>
            <td>{cat.visible_to.join(", ") || "Creator, approvers and super admins only"}</td><td>{button("vis", id)}</td></tr>
        ))}</tbody>
      </table></div></div>
      <div className="pc"><h3>Menu access</h3><div className="tw"><table>
        <thead><tr><th>Menu</th><th>Shown to</th><th></th></tr></thead>
        <tbody>{MENUS.map((m) => (
          <tr key={m.key}><td><b>{m.label}</b></td>
            <td>{(c.nav[m.key] ?? []).map((r) => ROLE_SHORT[r] + "s").join(", ") || "Super admins only"}</td><td>{button("nav", m.key)}</td></tr>
        ))}</tbody>
      </table></div></div>
      <div className="pc"><h3>Teams and approvers</h3><div className="tw"><table>
        <thead><tr><th>Team</th><th>L1</th><th>L2</th><th>Members</th><th></th></tr></thead>
        <tbody>{Object.entries(c.teams).map(([id, t]) => (
          <tr key={id}><td><b>{t.name}</b></td><td>{displayUsers(t.l1)}</td><td>{displayUsers(t.l2)}</td>
            <td>{displayUsers(t.members)}</td><td>{button("teamedit", id, "Update")}</td></tr>
        ))}</tbody>
      </table></div></div>
      <div className="pc"><h3>Super admins</h3><p>{displayUsers(c.platform.super_admins)}</p>
        <div style={{ marginTop: 10 }}>{button("admin", undefined, "Manage super admins")}</div>
        <p className="mut" style={{ marginTop: 10 }}>Approvers who are away are managed on the Delegating approver page. OPA escalates their requests automatically.</p>
      </div>
      <div className="pc"><h3>Data in OPA (read only)</h3><p className="mut">The same shape as data.json in the OPA bundle.</p>
        <pre style={{ maxHeight: 320, overflow: "auto" }}>{JSON.stringify({ platform: c.platform, nav: c.nav, catalogs: c.catalogs, teams: c.teams }, null, 2)}</pre>
      </div>
      {edit && govCatalogue && opaCard && (
        <RequestModal catalogue={govCatalogue} capability={opaCard} option={opaCard.options[kinds.indexOf(edit.kind)] ?? opaCard.options[0]}
          opa={edit} onClose={() => setEdit(null)} />
      )}
    </>
  );
}

