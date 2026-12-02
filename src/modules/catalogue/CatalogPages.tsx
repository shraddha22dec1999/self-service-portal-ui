import { useEffect, useState } from "react";
import { getErrorMessage } from "../../core/format";
import { displayUser } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { Brand, DeptLogo, Empty, ErrorNote, FieldError, Icon, Modal, RiskBadge } from "../../core/ui";
import { OPA_KINDS } from "../request/OpaFields";
import { RequestModal } from "../request/RequestModal";
import { catalogueApi } from "./api";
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

function AddTile({ label, onClick }: { label: string; onClick: () => void }) {
  return <button className="add" onClick={onClick}><span><Icon name="plus" size={34} />{label}</span></button>;
}

function CatalogHome() {
  const { me, data, go, canNav } = usePortal();
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<Pick | null>(null);
  const query = q.trim().toLowerCase();
  const hits = query
    ? data.catalogues.flatMap((c) => c.capabilities
      .filter((a) => `${a.name} ${a.description} ${a.options.join(" ")} ${c.name}`.toLowerCase().includes(query))
      .map((a) => ({ c, a })))
    : [];

  return (
    <>
      <section className="hero">
        <Brand size={46} />
        <h1>Everything you need, all in one place.</h1>
        <p className="hl">Your workplace services, made simple.</p>
        <div className="search">
          <Icon name="search" size={20} />
          <input type="search" placeholder="Search for a service or access..." value={q} onChange={(e) => setQ(e.target.value)}
            autoComplete="off" aria-label="Search for a service or access" />
        </div>
      </section>
      {query ? (
        <>
          <p className="sub" style={{ margin: "4px 0 12px" }}>{hits.length} result{hits.length === 1 ? "" : "s"} across catalogues you can see</p>
          <div className="grid">
            {hits.length ? hits.map(({ c, a }) => <CapabilityCard key={a.id} catalogue={c} capability={a} onPick={setPick} />)
              : <Empty title={`No service matches "${q}"`}>Try a different word, or ask the catalogue owner to add it.</Empty>}
          </div>
        </>
      ) : (
        <div className="grid">
          {data.catalogues.map((c) => (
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
          {canNav("create") && <AddTile label="Add New catalogue" onClick={() => go({ page: "create" })} />}
        </div>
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
  const hl = c.capabilities.find((a) => a.id === highlight);

  return (
    <>
      <button className="back" onClick={() => go({ page: "catalog" })}><Icon name="back" size={16} /> All catalogue</button>
      <h1>{c.name}</h1>
      <p className="lead">{c.description}</p>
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
        {canAdd && <AddTile label="Add New Card" onClick={() => setAdding(true)} />}
      </div>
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
