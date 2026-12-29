import { useEffect, useRef, useState } from "react";
import { fmt, getErrorMessage } from "../../core/format";
import { displayUser } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { DeptLogo, Empty, ErrorNote, FieldError, Icon, Modal, RiskBadge } from "../../core/ui";
import { OPA_KINDS } from "../request/OpaFields";
import { RequestModal } from "../request/RequestModal";
import { StatusBadge } from "../request/parts";
import { PRODUCT_CATALOGUE, PRODUCT_TEAM, recommendationsFor, type Recommendation } from "../request/productForms";
import { CLOUD_CATALOGUE } from "../request/cloudForms";
import { catalogueApi } from "./api";
import { CloudInventoryPanel } from "./CloudInventory";
import { GOVERNANCE_CATALOGUE, OPA_CAPABILITY, type Capability, type Catalogue, type Risk } from "./types";

type Pick = { catalogue: Catalogue; capability: Capability; optionIndex: number };

/** Service Catalog: the hero, search and catalogue grid, or one catalogue's cards. */
export function CatalogPage() {
  const { route } = usePortal();
  return route.catalogueId ? <CataloguePage id={route.catalogueId} highlight={route.capabilityId} /> : <CatalogHome />;
}

function RequestFor({ pick, onClose }: { pick: Pick; onClose: () => void }) {
  const isOpa = pick.catalogue.id === GOVERNANCE_CATALOGUE && pick.capability.name === OPA_CAPABILITY;
  return (
    <RequestModal
      catalogue={pick.catalogue}
      capability={pick.capability}
      option={pick.capability.options[pick.optionIndex]}
      opa={isOpa ? { kind: OPA_KINDS[pick.optionIndex] ?? "vis" } : undefined}
      onClose={onClose}
    />
  );
}

function CapabilityCard({ catalogue, capability, highlighted, onPick }: {
  catalogue: Catalogue;
  capability: Capability;
  highlighted?: boolean;
  onPick: (p: Pick) => void;
}) {
  return (
    <article id={`cap-${capability.id}`} className={`card cap${highlighted ? " hl" : ""}`}>
      <div className="r1"><h3>{capability.name}</h3><RiskBadge risk={capability.risk} /></div>
      <div className="sub">{catalogue.name}</div>
      <p style={{ color: "var(--ink2)" }}>{capability.description}</p>
      <span className="lab">What do you want to do?</span>
      <div className="opts">
        {capability.options.map((o, i) => (
          <button className="op" key={o} onClick={() => onPick({ catalogue, capability, optionIndex: i })}>
            {o}<Icon name="chev" size={14} />
          </button>
        ))}
      </div>
    </article>
  );
}

/** Requests suggested for the signed-in person's team. One click opens the form. */
function Recommended({ items, onPick }: { items: Recommendation[]; onPick: (p: Pick) => void }) {
  return (
    <section className="quick-section" style={{ marginTop: 22 }} aria-labelledby="recommended-title">
      <div className="section-heading">
        <div>
          <h2 id="recommended-title">Recommended for your team</h2>
          <p>Everyone in Product already has read access to Product repositories, Jira and Confluence. These are the usual next requests.</p>
        </div>
      </div>
      <div className="quick-grid">
        {items.map((item) => (
          <button className="quick-card" key={`${item.capability.id}-${item.optionIndex}`} onClick={() => onPick(item)}>
            <span className="quick-icon"><Icon name="plus" size={18} /></span>
            <span className="quick-copy"><b>{item.why}</b><small>{item.capability.name} · {item.capability.options[item.optionIndex]}</small></span>
            <Icon name="chev" size={16} />
          </button>
        ))}
      </div>
    </section>
  );
}

/** The "⋯" menu next to a catalogue's title. Closes on a choice, a click outside or Escape. */
function CatalogueMenu({ onAddCard }: { onAddCard: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="more-wrap" ref={box}>
      <button className="more-btn" aria-label="Catalogue actions" aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((o) => !o)}><Icon name="more" size={20} /></button>
      {open && (
        <div className="more-menu" role="menu">
          <button role="menuitem" autoFocus onClick={() => { setOpen(false); onAddCard(); }}>
            <Icon name="plus" size={16} />Add new card
          </button>
        </div>
      )}
    </div>
  );
}

function CatalogHome() {
  const { me, data, go } = usePortal();
  const [q, setQ] = useState("");
  const [department, setDepartment] = useState("All teams");
  const [pick, setPick] = useState<Pick | null>(null);
  const query = q.trim().toLowerCase();
  const departments = [...new Set(data.catalogues.map((catalogue) => catalogue.department))].sort();
  const visibleCatalogues = data.catalogues.filter((catalogue) => department === "All teams" || catalogue.department === department);
  const hits = query
    ? data.catalogues.flatMap((c) => c.capabilities
      .filter((a) => (department === "All teams" || c.department === department)
        && `${a.name} ${a.description} ${a.options.join(" ")} ${c.name} ${c.department}`.toLowerCase().includes(query))
      .map((a) => ({ c, a })))
    : [];
  const quickPicks = data.catalogues.flatMap((catalogue) => {
    const capability = catalogue.capabilities.find((item) => item.options.length > 0);
    return capability ? [{ catalogue, capability, option: capability.options[0], optionIndex: 0 }] : [];
  }).slice(0, 3);
  const recommended = recommendationsFor(me.team_ids, data.catalogues, data.mine, me.id).slice(0, 3);
  const openRequests = data.mine.filter((request) => ["PENDING_APPROVAL", "SCHEDULED", "ACTIVE", "PROVISIONING"].includes(request.status)).length;
  const unreadNotifications = data.notifications.filter((notification) => !notification.read).length;
  const recentRequests = [...data.mine]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 5);

  return (
    <>
      <section className="hero">
        <div className="eyebrow">YOUR WORKSPACE, CONNECTED</div>
        <div className="hero-heading">
          <h1>Service catalogue</h1>
        </div>
        <p className="workspace-subtitle">Browse the services available to you and raise requests through your existing approval workflow.</p>
        <div className="search">
          <Icon name="search" size={20} />
          <input type="search" placeholder="Search for a service or access..." value={q} onChange={(e) => setQ(e.target.value)}
            autoComplete="off" aria-label="Search for a service or access" />
        </div>
      </section>
      <section className="overview" aria-label="Workspace summary">
        <div className="stat"><span className="stat-label">Available catalogues</span><strong className="stat-value">{data.catalogues.length}</strong><span className="stat-note">Visible to your account</span></div>
        <div className="stat"><span className="stat-label">My open requests</span><strong className="stat-value">{openRequests}</strong><span className="stat-note">Pending or in progress</span></div>
        <div className="stat"><span className="stat-label">Awaiting my approval</span><strong className="stat-value">{data.approvals.length}</strong><span className="stat-note">Needs your attention</span></div>
        <div className="stat"><span className="stat-label">Unread notifications</span><strong className="stat-value">{unreadNotifications}</strong><span className="stat-note">New updates</span></div>
      </section>
      {!query && recommended.length > 0 && <Recommended items={recommended} onPick={setPick} />}
      {!query && recommended.length === 0 && quickPicks.length > 0 && (
        <section className="quick-section" aria-labelledby="quick-title">
          <div className="section-heading">
            <div><h2 id="quick-title">Quick access</h2><p>Start with a service available in your catalogues.</p></div>
          </div>
          <div className="quick-grid">
            {quickPicks.map(({ catalogue, capability, option, optionIndex }) => (
              <button className="quick-card" key={`${catalogue.id}-${capability.id}-${optionIndex}`}
                onClick={() => setPick({ catalogue, capability, optionIndex })}>
                <span className="quick-icon"><Icon name="plus" size={18} /></span>
                <span className="quick-copy"><b>{option}</b><small>{catalogue.name} · {capability.name}</small></span>
                <Icon name="chev" size={16} />
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="catalog-toolbar">
        <div className="catalog-filters" role="group" aria-label="Filter catalogues by department">
          {["All teams", ...departments].map((item) => (
            <button key={item} className={`catalog-filter ${department === item ? "selected" : ""}`}
              aria-pressed={department === item} onClick={() => setDepartment(item)}>{item}</button>
          ))}
        </div>
        <span className="catalog-count">{query
          ? `${hits.length} ${hits.length === 1 ? "service" : "services"}`
          : `${visibleCatalogues.length} ${visibleCatalogues.length === 1 ? "catalogue" : "catalogues"}`}</span>
      </div>
      {query ? (
        <>
          <p className="sub" style={{ margin: "4px 0 12px" }}>{hits.length} result{hits.length === 1 ? "" : "s"} across catalogues you can see</p>
          <div className="grid">
            {hits.length ? hits.map(({ c, a }) => <CapabilityCard key={a.id} catalogue={c} capability={a} onPick={setPick} />)
              : <Empty title={`No service matches "${q}"`}>Try a different word, or ask the catalogue owner to add it.</Empty>}
          </div>
        </>
      ) : (
        <>
          <div className="grid">
            {visibleCatalogues.map((c) => (
              <article key={c.id} className="card cat" tabIndex={0} role="link" aria-label={`Open ${c.name}`}
                onClick={() => go({ page: "catalog", catalogueId: c.id })}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), go({ page: "catalog", catalogueId: c.id }))}>
                <div className="ct"><span className="dept"><DeptLogo dept={c.department} size={20} />{c.department}</span></div>
                <h3>{c.name}</h3>
                <div className="sub">{c.businessUnit} services</div>
                <ul className="pts">{c.capabilities.slice(0, 3).map((a) => <li key={a.id}>{a.name}</li>)}</ul>
                <div className="cf"><span>{c.capabilities.length} capabilities</span><span className="lnk">Explore catalogue &rarr;</span></div>
              </article>
            ))}
            {data.catalogues.length === 0 && <Empty title="No catalogues to show">OPA has not made any catalogue visible to {displayUser(me.id)} yet.</Empty>}
            {data.catalogues.length > 0 && visibleCatalogues.length === 0 && <Empty title="No catalogues in this department">Choose another filter to see available services.</Empty>}
          </div>
        </>
      )}
      {!query && (
        <section className="activity-section" aria-labelledby="recent-activity-title">
          <div className="section-heading">
            <h2 id="recent-activity-title">Recent activity</h2>
            <button className="lnk activity-link" onClick={() => go({ page: "requests" })}>View all requests<Icon name="chev" size={14} /></button>
          </div>
          {recentRequests.length > 0 ? (
            <div className="tw">
              <table>
                <thead><tr><th>Request</th><th>Catalogue</th><th>Status</th><th>Submitted</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {recentRequests.map((request) => (
                    <tr key={request.id}>
                      <td><b>{request.capability}: {request.option}</b><br /><span className="mut mono">{request.id}</span></td>
                      <td>{request.catalogueName ?? request.catalogueId}</td>
                      <td><StatusBadge status={request.status} /></td>
                      <td>{fmt(request.createdAt)}</td>
                      <td><button className="lnk activity-link" onClick={() => go({ page: "requests", requestId: request.id })}>View details</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="No recent activity">Your submitted requests will appear here.</Empty>}
        </section>
      )}
      {pick && <RequestFor pick={pick} onClose={() => setPick(null)} />}
    </>
  );
}

function CataloguePage({ id, highlight }: { id: string; highlight?: number }) {
  const { me, data, go } = usePortal();
  const [pick, setPick] = useState<Pick | null>(null);
  const [adding, setAdding] = useState(false);
  const c = data.catalogues.find((x) => x.id === id);

  useEffect(() => {
    if (highlight != null) document.getElementById(`cap-${highlight}`)?.scrollIntoView({ block: "center" });
  }, [highlight]);

  if (!c) {
    return (
      <>
        <button className="back" onClick={() => go({ page: "catalog" })}><Icon name="back" size={16} /> All catalogue</button>
        <Empty title="This catalogue is not available">It does not exist, or OPA does not make it visible to you.</Empty>
      </>
    );
  }
  const canAdd = me.role === "admin" || c.creator === me.id;
  const recommended = c.id === PRODUCT_CATALOGUE && me.team_ids.includes(PRODUCT_TEAM)
    ? recommendationsFor([PRODUCT_TEAM], data.catalogues, data.mine, me.id) : [];
  const hl = c.capabilities.find((a) => a.id === highlight);

  return (
    <>
      <button className="back" onClick={() => go({ page: "catalog" })}><Icon name="back" size={16} /> All catalogue</button>
      <div className="title-row">
        <h1>{c.name}</h1>
        {canAdd && <CatalogueMenu onAddCard={() => setAdding(true)} />}
      </div>
      <p className="lead">{c.description}</p>
      {recommended.length > 0 && <Recommended items={recommended} onPick={setPick} />}
      <div className="chips">
        <span className="chip"><DeptLogo dept={c.department} size={18} /><b>{c.department}</b></span>
        <span className="chip">Business unit: <b>{c.businessUnit}</b></span>
        <span className="chip">Created by: <b>{displayUser(c.creator)}</b></span>
        <button className="chip lnk" onClick={() => go({ page: "details", catalogueId: c.id })}>Service details &rarr;</button>
      </div>
      <div className="legend">Risk type: <RiskBadge risk="Low" /> <RiskBadge risk="Medium" /> <RiskBadge risk="High" /></div>
      {hl && <div className="note" style={{ margin: "0 0 16px" }}>Choose what you want to do under <b>{hl.name}</b> to raise the request.</div>}
      <div className="grid">
        {c.capabilities.map((a) => <CapabilityCard key={a.id} catalogue={c} capability={a} highlighted={a.id === highlight} onPick={setPick} />)}
      </div>
      {c.id === CLOUD_CATALOGUE && <CloudInventoryPanel />}
      {pick && <RequestFor pick={pick} onClose={() => setPick(null)} />}
      {adding && <AddCardModal catalogue={c} onClose={() => setAdding(false)} />}
    </>
  );
}

function AddCardModal({ catalogue, onClose }: { catalogue: Catalogue; onClose: () => void }) {
  const { user, reloadData, toast } = usePortal();
  const [name, setName] = useState("");
  const [risk, setRisk] = useState("");
  const [description, setDescription] = useState("");
  const [options, setOptions] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    const ops = options.split("\n").map((x) => x.trim()).filter(Boolean);
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Name is mandatory.";
    if (!risk) errs.risk = "Choose a risk type.";
    if (!description.trim()) errs.description = "Description is mandatory.";
    if (!ops.length) errs.options = "Add at least one option.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await catalogueApi.addCapability(user, catalogue.id, { name: name.trim(), risk: risk as Risk, description: description.trim(), options: ops });
      await reloadData();
      onClose();
      toast(`Card added to ${catalogue.name}`);
    } catch (e) {
      setFailure(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <h2>Add New Card</h2>
      <p className="sub" style={{ marginTop: 4 }}>A capability in {catalogue.name}. All fields are mandatory.</p>
      {failure && <div style={{ marginTop: 12 }}><ErrorNote message={failure} /></div>}
      <label className="f" htmlFor="an">Name <i>*</i></label>
      <input className="fld" id="an" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Grant database access" />
      <FieldError text={errors.name} />
      <label className="f" htmlFor="ar">Risk type <i>*</i></label>
      <select className="fld" id="ar" value={risk} onChange={(e) => setRisk(e.target.value)}>
        <option value="">Choose</option>
        {["Low", "Medium", "High"].map((x) => <option key={x}>{x}</option>)}
      </select>
      <FieldError text={errors.risk} />
      <label className="f" htmlFor="ad">Description <i>*</i></label>
      <textarea className="fld" id="ad" value={description} onChange={(e) => setDescription(e.target.value)} />
      <FieldError text={errors.description} />
      <label className="f" htmlFor="ao">Options: what can people do here? <i>*</i></label>
      <textarea className="fld" id="ao" value={options} onChange={(e) => setOptions(e.target.value)} placeholder="One option per line" />
      <FieldError text={errors.options} />
      <div className="mact">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={() => void save()} disabled={busy}>Add card</button>
      </div>
    </Modal>
  );
}
