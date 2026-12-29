import { useState } from "react";
import { bffApi } from "../../bff/api";
import { getErrorMessage, money } from "../../core/format";
import { displayUser, displayUsers, people, titleOf } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { DeptLogo, Empty, ErrorNote, FieldError, Loading, RiskBadge, departments, useLoad } from "../../core/ui";
import { catalogueApi } from "./api";
import type { Billing, IntegrationLinks } from "./types";

type Tab = "team" | "services" | "links" | "integrations" | "billing";
const TABS: [Tab, string][] = [["team", "Team and roles"], ["services", "Services provided"], ["links", "Tools & resources"], ["integrations", "Integrations"], ["billing", "Billing & Cost"]];
const ROLE_RANK: Record<string, number> = { "Catalogue owner": 0, "L1 approver": 1, "L2 approver": 2, "Team member": 3 };

/** Who runs a service, what it provides, where its code and boards live, and what it costs. */
export function ServiceDetailsPage() {
  const { user, me, data, route, go } = usePortal();
  const [tab, setTab] = useState<Tab>("team");
  const visible = data.catalogues;
  const selected = visible.find((c) => c.id === route.catalogueId)?.id ?? visible[0]?.id;
  const details = useLoad(() => (selected ? bffApi.serviceDetails(user, selected) : Promise.resolve(null)), [selected, data]);
  const d = details.data;
  const c = d?.catalogue;
  const servicePeople = d?.people ?? [];

  if (!selected) return <Empty title="No services to show" />;
  const canManageIntegrations = !!c && (me.role === "admin" || c.creator === user);

  return (
    <>
      <div className="ph">
        <div><h1>Service details</h1><p className="lead">Who runs a service, what it provides, where its code and boards live, and what it costs.</p></div>
        <div>
          <label className="lab" htmlFor="dsel" style={{ margin: "0 0 4px" }}>Service</label>
          <select className="fld" id="dsel" style={{ minWidth: 240 }} value={selected}
            onChange={(e) => go({ page: "details", catalogueId: e.target.value })}>
            {visible.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </div>
      </div>
      {details.error ? <ErrorNote message={details.error} onRetry={details.reload} />
        : !d || !c || d.catalogue.id !== selected ? <Loading message="Loading service details…" /> : (
          <>
            <div className="pc" style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
              <DeptLogo dept={c.department} size={44} />
              <div style={{ flex: 1, minWidth: 220 }}><h2>{c.name}</h2><div className="sub">{c.businessUnit} services</div></div>
              <span className="chip">Business unit: <b>{c.businessUnit}</b></span>
              <span className="chip">Department: <b>{c.department}</b></span>
              <button className="lnk" onClick={() => go({ page: "catalog", catalogueId: c.id })}>Open catalogue &rarr;</button>
            </div>
            <div className="tabs" role="tablist">
              {TABS.map(([k, label]) => <button key={k} className={`tab ${tab === k ? "on" : ""}`} role="tab" onClick={() => setTab(k)}>{label}</button>)}
            </div>
            {tab === "team" && (
              <>
                <div className="tw"><table>
                  <thead><tr><th>Name</th><th>Title</th><th>Role in this service</th><th>Status</th></tr></thead>
                  <tbody>
                    {[...servicePeople].sort((a, b) => Math.min(...a.roles.map((r) => ROLE_RANK[r] ?? 9)) - Math.min(...b.roles.map((r) => ROLE_RANK[r] ?? 9))).map((p) => (
                      <tr key={p.id}>
                        <td><b>{displayUser(p.id)}</b></td>
                        <td>{titleOf(p.id)}</td>
                        <td>{p.roles.map((r) => <span key={r} className={`badge ${r === "Team member" ? "gray" : r === "Catalogue owner" ? "ink" : "warn"}`} style={{ margin: "0 6px 4px 0" }}>{r}</span>)}</td>
                        <td>{p.left
                          ? <span className="badge gray">Inactive</span>
                          : p.away
                            ? <span className="badge warn">Out of Office</span>
                            : <span className="badge ok">Active</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
                <p className="hint">
                  {d.team ? <>Owning team: <b>{d.team.name}</b> (L1 {displayUsers(d.team.l1) || "none"}, L2 {displayUsers(d.team.l2) || "none"}). </> : null}
                  Platform admin ({displayUsers(d.superAdmins)}) has global access to every service and is not assigned to a team. Team and roles come from OPA.
                </p>
              </>
            )}
            {tab === "services" && (
              <div className="tw"><table>
                <thead><tr><th>Capability</th><th>Risk</th><th>What people can do</th><th></th></tr></thead>
                <tbody>
                  {d.servicesProvided.map((a) => (
                    <tr key={a.id}>
                      <td><b>{a.name}</b><br /><span className="mut">{a.description}</span></td>
                      <td><RiskBadge risk={a.risk} /></td>
                      <td>{a.options.map((o) => <span key={o} className="chip" style={{ margin: "0 6px 6px 0" }}>{o}</span>)}</td>
                      <td><button className="lnk" onClick={() => go({ page: "catalog", catalogueId: c.id, capabilityId: a.id })}>Request</button></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            {tab === "links" && (d.toolsAndResources.length ? (
              <>
                <div className="tw"><table>
                  <thead><tr><th>Resource</th><th>Tool</th><th>Category</th><th></th></tr></thead>
                  <tbody>
                    {d.toolsAndResources.map((l) => (
                      <tr key={l.url + l.name}>
                        <td><b>{l.name}</b><br /><span className="mut">{l.description}</span><br /><span className="mono mut">{l.url}</span></td>
                        <td><span className="badge gray">{l.tool}</span></td>
                        <td>{l.category}</td>
                        <td><a className="lnk" href={l.url} target="_blank" rel="noopener noreferrer">Open &nearr;</a></td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
                <p className="hint">These are placeholder links for the demo. Each team will add its real GitHub repository, Jira board and other links.</p>
              </>
            ) : <Empty title="No tools or resources yet">The service owner has not added a GitHub repository or Jira board.</Empty>)}
            {tab === "integrations" && (
              <IntegrationSettings key={selected} user={user} catalogueId={selected} links={d.integrationLinks}
                canManage={canManageIntegrations} onSaved={details.reload} />
            )}
            {tab === "billing" && (!d.billingAllowed
              ? <Empty title="Billing & Cost is restricted">OPA shows it to approvers and super admins. Ask your L1 approver if you need these numbers.</Empty>
              : !d.billing ? <Empty title="Billing is not set up for this service">Ask the service owner to add a cost centre.</Empty>
              : <BillingView billing={d.billing} />)}
          </>
        )}
    </>
  );
}

function IntegrationSettings({ user, catalogueId, links, canManage, onSaved }: {
  user: string;
  catalogueId: string;
  links: IntegrationLinks;
  canManage: boolean;
  onSaved: () => void;
}) {
  const { toast } = usePortal();
  const [form, setForm] = useState(links);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  function setField(key: keyof IntegrationLinks, value: string) {
    setForm((current) => ({ ...current, [key]: value || null }));
  }

  async function save() {
    setBusy(true);
    setFailure("");
    try {
      await catalogueApi.updateIntegrations(user, catalogueId, form);
      onSaved();
      toast("Service integration links updated");
    } catch (error) {
      setFailure(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pg">
      <div className="pc">
        <h3>Service integrations</h3>
        <p className="hint" style={{ marginBottom: 16 }}>
          Add service identifiers and direct links. These mappings provide context in requests; they do not create Freshservice tickets or synchronize CMDB or Academy records.
        </p>
        {failure && <ErrorNote message={failure} />}
        {canManage ? (
          <>
            <div className="row">
              <div>
                <label className="f" htmlFor="cmdb-ci">CMDB CI ID</label>
                <input className="fld" id="cmdb-ci" maxLength={128} value={form.cmdbCiId ?? ""}
                  onChange={(e) => setField("cmdbCiId", e.target.value)} />
              </div>
              <div>
                <label className="f" htmlFor="cmdb-url">CMDB record URL</label>
                <input className="fld" id="cmdb-url" type="url" maxLength={500} value={form.cmdbUrl ?? ""}
                  onChange={(e) => setField("cmdbUrl", e.target.value)} placeholder="https://…" />
              </div>
            </div>
            <div className="row">
              <div>
                <label className="f" htmlFor="freshservice-item">Freshservice service item ID</label>
                <input className="fld" id="freshservice-item" maxLength={128} value={form.freshserviceServiceItemId ?? ""}
                  onChange={(e) => setField("freshserviceServiceItemId", e.target.value)} />
              </div>
              <div>
                <label className="f" htmlFor="freshservice-url">Freshservice service URL</label>
                <input className="fld" id="freshservice-url" type="url" maxLength={500} value={form.freshserviceUrl ?? ""}
                  onChange={(e) => setField("freshserviceUrl", e.target.value)} placeholder="https://…" />
              </div>
            </div>
            <div className="row">
              <div>
                <label className="f" htmlFor="academy-course">Academy course ID</label>
                <input className="fld" id="academy-course" maxLength={128} value={form.academyCourseId ?? ""}
                  onChange={(e) => setField("academyCourseId", e.target.value)} />
              </div>
              <div>
                <label className="f" htmlFor="academy-url">Academy course URL</label>
                <input className="fld" id="academy-url" type="url" maxLength={500} value={form.academyUrl ?? ""}
                  onChange={(e) => setField("academyUrl", e.target.value)} placeholder="https://…" />
              </div>
            </div>
            <label className="f" htmlFor="knowledge-url">Knowledge base URL</label>
            <input className="fld" id="knowledge-url" type="url" maxLength={500} value={form.knowledgeBaseUrl ?? ""}
              onChange={(e) => setField("knowledgeBaseUrl", e.target.value)} placeholder="https://…" />
            <div className="mact"><button className="btn" onClick={() => void save()} disabled={busy}>
              {busy ? "Saving…" : "Save integration links"}
            </button></div>
          </>
        ) : <p className="mut">Only the catalogue owner or a super admin can edit these mappings.</p>}
      </div>
      <div className="pc">
        <h3>Current links</h3>
        <IntegrationLink label="CMDB" id={links.cmdbCiId} url={links.cmdbUrl} />
        <IntegrationLink label="Freshservice" id={links.freshserviceServiceItemId} url={links.freshserviceUrl} />
        <IntegrationLink label="Mishcon Learning Academy" id={links.academyCourseId} url={links.academyUrl} />
        <IntegrationLink label="Knowledge base" id={null} url={links.knowledgeBaseUrl} />
        <p className="hint" style={{ marginTop: 16 }}>Keep API credentials in server-side configuration, never in these catalogue fields.</p>
      </div>
    </div>
  );
}

function IntegrationLink({ label, id, url }: { label: string; id: string | null; url: string | null }) {
  return (
    <div style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
      <b>{label}</b>
      {id && <span className="mono mut" style={{ marginLeft: 8 }}>{id}</span>}
      {url ? <div><a className="lnk" href={url} target="_blank" rel="noopener noreferrer">Open link &nearr;</a></div>
        : <div className="hint">No link configured</div>}
    </div>
  );
}

function MoneyBars({ items, max, limit }: { items: [string, number][]; max: number; limit?: number }) {
  return (
    <>
      {items.map(([label, v]) => (
        <div className="bar m" key={label}>
          <span>{label}</span>
          <div className="t"><i className={limit && v > limit ? "over" : ""} style={{ width: `${(v / max) * 100}%` }} /></div>
          <b>{money(v)}</b>
        </div>
      ))}
    </>
  );
}

function BillingView({ billing: b }: { billing: Billing }) {
  const months = b.lastSixMonths.map((m) => m.amount);
  const now = months[months.length - 1] ?? 0;
  const avg = months.reduce((a, x) => a + x, 0) / Math.max(1, months.length);
  const max = Math.max(b.monthlyBudget, ...months);
  return (
    <>
      <div className="tiles">
        <div className="tile r"><b>{money(now)}</b><span>This month</span></div>
        <div className="tile"><b>{money(b.monthlyBudget)}</b><span>Monthly budget</span></div>
        <div className="tile"><b>{Math.round((now / b.monthlyBudget) * 100)}%</b><span>Budget used</span></div>
        <div className="tile"><b>{money(avg)}</b><span>Six-month average</span></div>
        <div className="tile"><b style={{ fontSize: 22 }}>{b.costCentre}</b><span>Cost centre</span></div>
      </div>
      <div className="two">
        <div className="pc"><h3>Last six months</h3>
          <MoneyBars items={b.lastSixMonths.map((m) => [m.month, m.amount])} max={max} limit={b.monthlyBudget} />
          <p className="hint">Red bars went over the {money(b.monthlyBudget)} monthly budget.</p>
        </div>
        <div className="pc"><h3>This month by capability</h3>
          <MoneyBars items={b.thisMonthByCapability.map((x) => [x.capability, x.amount])} max={Math.max(1, ...b.thisMonthByCapability.map((x) => x.amount))} />
        </div>
      </div>
      <p className="hint">Costs are charged to {b.costCentre}. Billing contact: {displayUser(b.contact)}. Figures are sample data for the demo.</p>
    </>
  );
}

/** Create a catalogue for a team the user manages; widen visibility with an OPA request. */
export function CatalogCreationPage() {
  const { user, me, data, reloadData, toast, go } = usePortal();
  const [f, setF] = useState(() => {
    const team = me.catalogue_teams[0];
    return {
      name: "", department: "", businessUnit: "", description: "",
      teamId: team?.id ?? "", l1: team?.l1[0] ?? "", l2: team?.l2[0] ?? "",
    };
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const selectedTeam = me.catalogue_teams.find((team) => team.id === f.teamId);
  const mine = me.role === "admin" ? data.catalogues : data.catalogues.filter((c) => c.creator === me.id);

  async function save() {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Name is mandatory.";
    else if (data.catalogues.some((c) => c.name.toLowerCase() === f.name.trim().toLowerCase())) e.name = "A catalogue with this name already exists.";
    if (!f.department) e.department = "Choose a department.";
    if (!f.businessUnit.trim()) e.businessUnit = "Business unit is mandatory.";
    if (!f.description.trim()) e.description = "Description is mandatory.";
    if (!f.teamId) e.teamId = "Choose a team you manage.";
    if (!f.l1) e.l1 = "Choose an L1 approver.";
    if (!f.l2) e.l2 = "Choose an L2 approver.";
    else if (f.l1 === f.l2) e.l2 = "L1 and L2 must be different people.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setFailure("");
    try {
      const c = await catalogueApi.create(user, {
        name: f.name.trim(), department: f.department, businessUnit: f.businessUnit.trim(),
        teamId: f.teamId, description: f.description.trim(), l1: f.l1, l2: f.l2,
      });
      await reloadData();
      go({ page: "catalog", catalogueId: c.id });
      toast(`${c.name} created. Add its first card`);
    } catch (err) {
      setFailure(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const select = (id: "l1" | "l2") => (
    <select className="fld" id={id} value={f[id]} onChange={(e) => set({ [id]: e.target.value })}>
      <option value="">Choose</option>
      {people.filter((p) => selectedTeam?.[id].includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  );

  return (
    <>
      <div className="ph"><div><h1>Catalog creation</h1><p className="lead">Team managers can create a catalogue for a team they lead. It starts visible to that team; widen visibility with an OPA Configurations request.</p></div></div>
      <div className="pg">
        <div className="pc"><h3>New catalogue</h3>
          {failure && <ErrorNote message={failure} />}
          <label className="f" htmlFor="catalogue-team">Owning team <i>*</i></label>
          <select className="fld" id="catalogue-team" value={f.teamId} onChange={(e) => {
            const team = me.catalogue_teams.find((item) => item.id === e.target.value);
            set({ teamId: e.target.value, l1: team?.l1[0] ?? "", l2: team?.l2[0] ?? "" });
          }}>
            <option value="">Choose a team</option>
            {me.catalogue_teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select>
          <FieldError text={errors.teamId} />
          <label className="f" htmlFor="cn">Catalogue name <i>*</i></label>
          <input className="fld" id="cn" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Data Platform" />
          <FieldError text={errors.name} />
          <label className="f" htmlFor="cd">Department <i>*</i></label>
          <select className="fld" id="cd" value={f.department} onChange={(e) => set({ department: e.target.value })}>
            <option value="">Choose a department</option>
            {departments.map((k) => <option key={k}>{k}</option>)}
          </select>
          <FieldError text={errors.department} />
          <div className="hint" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
            {f.department ? <><DeptLogo dept={f.department} size={24} /> Logo from storage: <span className="mono">storage://logos/{f.department.toLowerCase()}.svg</span></>
              : "The department logo is kept in storage, one per department."}
          </div>
          <label className="f" htmlFor="cb">Business unit <i>*</i></label>
          <input className="fld" id="cb" value={f.businessUnit} onChange={(e) => set({ businessUnit: e.target.value })} placeholder="e.g. Engineering" />
          <FieldError text={errors.businessUnit} />
          <label className="f" htmlFor="cde">Description <i>*</i></label>
          <textarea className="fld" id="cde" value={f.description} onChange={(e) => set({ description: e.target.value })} placeholder="What can people get here?" />
          <FieldError text={errors.description} />
          <div className="row">
            <div><label className="f" htmlFor="l1">L1 approver <i>*</i></label>{select("l1")}<FieldError text={errors.l1} /></div>
            <div><label className="f" htmlFor="l2">L2 approver <i>*</i></label>{select("l2")}<FieldError text={errors.l2} /></div>
          </div>
          <div className="mact"><button className="btn" onClick={() => void save()} disabled={busy}>Create catalogue</button></div>
        </div>
        <div className="pc"><h3>{me.role === "admin" ? "All catalogues" : "Catalogues you created"}</h3>
          {mine.length ? (
            <div className="tw"><table>
              <thead><tr><th>Catalogue</th><th>Department</th><th>L1 / L2</th><th></th></tr></thead>
              <tbody>
                {mine.map((c) => (
                  <tr key={c.id}>
                    <td><b>{c.name}</b><br /><span className="mut">{c.capabilities.length} capabilities</span></td>
                    <td>{c.department}</td>
                    <td>{displayUser(c.l1)} / {displayUser(c.l2)}</td>
                    <td><button className="lnk" onClick={() => go({ page: "catalog", catalogueId: c.id })}>Open</button></td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          ) : <p className="mut">You have not created a catalogue yet.</p>}
        </div>
      </div>
    </>
  );
}
