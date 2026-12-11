import { useState } from "react";
import { bffApi } from "../../bff/api";
import { getErrorMessage, money } from "../../core/format";
import { displayUser, displayUsers, people, titleOf } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { DeptLogo, Empty, ErrorNote, FieldError, Loading, RiskBadge, departments, useLoad } from "../../core/ui";
import { catalogueApi } from "./api";
import type { Billing } from "./types";

type Tab = "team" | "services" | "links" | "billing";
const TABS: [Tab, string][] = [["team", "Team and roles"], ["services", "Services provided"], ["links", "Tools & resources"], ["billing", "Billing & Cost"]];
const ROLE_RANK: Record<string, number> = { "Catalogue owner": 0, "L1 approver": 1, "L2 approver": 2, "Team member": 3 };

/** Who runs a service, what it provides, where its code and boards live, and what it costs. */
export function ServiceDetailsPage() {
  const { user, data, route, go } = usePortal();
  const [tab, setTab] = useState<Tab>("team");
  const visible = data.catalogues;
  const selected = visible.find((c) => c.id === route.catalogueId)?.id ?? visible[0]?.id;
  const details = useLoad(() => (selected ? bffApi.serviceDetails(user, selected) : Promise.resolve(null)), [selected, data]);

  if (!selected) return <Empty title="No services to show" />;
  const d = details.data;
  const c = d?.catalogue;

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
                    {[...d.people].sort((a, b) => Math.min(...a.roles.map((r) => ROLE_RANK[r] ?? 9)) - Math.min(...b.roles.map((r) => ROLE_RANK[r] ?? 9))).map((p) => (
                      <tr key={p.id}>
                        <td><b>{displayUser(p.id)}</b></td>
                        <td>{titleOf(p.id)}</td>
                        <td>{p.roles.map((r) => <span key={r} className={`badge ${r === "Team member" ? "gray" : r === "Catalogue owner" ? "ink" : "warn"}`} style={{ margin: "0 6px 4px 0" }}>{r}</span>)}</td>
                        <td>{p.away ? <span className="badge gray">Away</span> : <span className="badge ok">Available</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
                <p className="hint">
                  {d.team ? <>Owning team: <b>{d.team.name}</b> (L1 {displayUsers(d.team.l1) || "none"}, L2 {displayUsers(d.team.l2) || "none"}). </> : null}
                  Super admins ({displayUsers(d.superAdmins)}) are global. They belong to no team and can act on every service. Team and roles come from OPA.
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
            {tab === "billing" && (!d.billingAllowed
              ? <Empty title="Billing & Cost is restricted">OPA shows it to approvers and super admins. Ask your L1 approver if you need these numbers.</Empty>
              : !d.billing ? <Empty title="Billing is not set up for this service">Ask the service owner to add a cost centre.</Empty>
              : <BillingView billing={d.billing} />)}
          </>
        )}
    </>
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

/** Create a catalogue. It starts visible to the creator's team; widen it with an OPA request. */
export function CatalogCreationPage() {
  const { user, me, data, reloadData, toast, go } = usePortal();
  const [f, setF] = useState({ name: "", department: "", businessUnit: "", description: "", l1: "", l2: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });
  const mine = me.role === "admin" ? data.catalogues : data.catalogues.filter((c) => c.creator === me.id);

  async function save() {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Name is mandatory.";
    else if (data.catalogues.some((c) => c.name.toLowerCase() === f.name.trim().toLowerCase())) e.name = "A catalogue with this name already exists.";
    if (!f.department) e.department = "Choose a department.";
    if (!f.businessUnit.trim()) e.businessUnit = "Business unit is mandatory.";
    if (!f.description.trim()) e.description = "Description is mandatory.";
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
        description: f.description.trim(), l1: f.l1, l2: f.l2,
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
      {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  );

  return (
    <>
      <div className="ph"><div><h1>Catalog creation</h1><p className="lead">Create a catalogue for a team. All fields are mandatory. You can add capabilities to a catalogue you created. A new catalogue starts visible to your team only. Widen it with an OPA Configurations request.</p></div></div>
      <div className="pg">
        <div className="pc"><h3>New catalogue</h3>
          {failure && <ErrorNote message={failure} />}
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
