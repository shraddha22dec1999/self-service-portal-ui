import { useState } from "react";
import { bffApi } from "../../bff/api";
import { getErrorMessage } from "../../core/format";
import { displayUsers, people, teams } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { ErrorNote, FieldError, Loading, Modal, RiskBadge, useLoad } from "../../core/ui";
import type { Capability } from "../catalogue/types";
import { requestApi } from "./api";
import { OpaFields, buildOpaChange, initialOpaForm, type OpaForm, type OpaKind } from "./OpaFields";
import { lifecycleOf } from "./lifecycle";

const MONTHS = Array.from({ length: 25 }, (_, i) => i);
const DAYS = Array.from({ length: 31 }, (_, i) => i);

/** A date as yyyy-mm-dd in the browser's time zone. */
function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Raise a request for one option of a capability card. For the "OPA Configurations" card it also
 * collects the OPA change, which provisioning publishes to OPA once the request is approved. For
 * "Onboard a joiner" and "Offboard a leaver" it collects the person and the date the change runs.
 */
export function RequestModal({ catalogue, capability, option, opa, onClose }: {
  catalogue: { id: string; name: string };
  capability: Capability;
  option: string;
  /** Set for OPA configuration changes. `pick` preselects a catalogue, menu or team. */
  opa?: { kind: OpaKind; pick?: string };
  onClose: () => void;
}) {
  const { user, me, reloadData, toast, go } = usePortal();
  const [justification, setJustification] = useState("");
  const [timed, setTimed] = useState(true);
  const [months, setMonths] = useState(0);
  const [days, setDays] = useState(30);
  const [backup, setBackup] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const config = useLoad(() => (opa ? bffApi.opa(user) : Promise.resolve(null)), [opa?.kind]);
  const [opaForm, setOpaForm] = useState<OpaForm | null>(null);
  const form = opaForm ?? (opa && config.data ? initialOpaForm(opa.kind, config.data, opa.pick) : null);

  // Joiners and leavers.
  const lifecycle = lifecycleOf(capability.name);
  const [today] = useState(() => isoDay(new Date()));
  const [personName, setPersonName] = useState("");
  const [personTitle, setPersonTitle] = useState("");
  // Start with a team the manager approves for.
  const [team, setTeam] = useState(() => (teams.find((t) => me.approver_for.includes(t.name)) ?? teams[0])?.id ?? "");
  const [leaver, setLeaver] = useState("");
  const [date, setDate] = useState(today);
  const leavers = people.filter((p) => p.id !== user && !p.admin);
  const managerOnly = lifecycle !== null && me.role === "employee";

  const l1 = me.approvers.L1, l2 = me.approvers.L2;
  const merged = l1.length === l2.length && l1.every((x) => l2.includes(x));
  const chain = merged ? [{ level: "L1 + L2", who: l1 }] : [{ level: "L1", who: l1 }, { level: "L2", who: l2 }];

  async function submit() {
    const errs: Record<string, string> = {};
    if (!justification.trim()) errs.just = "Add a short justification so approvers can decide.";
    const backupId = people.find((p) => p.id === backup.trim() || p.name.toLowerCase() === backup.trim().toLowerCase())?.id;
    if (!backup.trim()) errs.bk = "Backup owner is mandatory.";
    else if (!backupId) errs.bk = "Pick a name from the employee list.";
    else if (backupId === user) errs.bk = "Backup owner must be someone other than you.";
    if (lifecycle === "JOIN") {
      if (!personName.trim()) errs.pname = "Enter the joiner's full name.";
      if (!personTitle.trim()) errs.ptitle = "Enter their job title.";
      if (!teams.some((t) => t.id === team)) errs.pteam = "Choose the team they join.";
    }
    if (lifecycle === "LEAVE" && !leavers.some((p) => p.id === leaver)) errs.pleaver = "Choose who is leaving.";
    if (lifecycle && !date) errs.pdate = "Choose the date.";
    if (!opa && !lifecycle && timed && months === 0 && days === 0) errs.dur = "Choose at least 1 day or 1 month, or select Permanent access.";
    let change: { path: string; value: unknown } | null = null;
    if (opa) {
      if (!form || !config.data) errs.opa = "The OPA configuration has not loaded yet.";
      else {
        const built = buildOpaChange(form, config.data);
        if ("errors" in built) Object.assign(errs, built.errors);
        else change = built;
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length || !backupId) return;
    setBusy(true);
    setFailure("");
    try {
      const created = await requestApi.create(user, {
        catalogueId: catalogue.id,
        capability: capability.name,
        option,
        justification: justification.trim(),
        backupOwner: backupId,
        permanent: opa || lifecycle ? true : !timed,
        months: opa || lifecycle || !timed ? 0 : months,
        days: opa || lifecycle || !timed ? 0 : days,
        ...(change ? { opaPath: change.path, opaValue: change.value } : {}),
        ...(lifecycle === "JOIN" ? { person: { name: personName.trim(), title: personTitle.trim(), team, date } } : {}),
        ...(lifecycle === "LEAVE" ? { person: { id: leaver, date } } : {}),
      });
      await reloadData();
      onClose();
      go({ page: "requests" });
      toast(`${created.id} submitted${created.person ? ` for ${created.person.name}` : ""}. Approvers have been notified`);
    } catch (e) {
      setFailure(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <h2>{capability.name}</h2>
      <p className="sub" style={{ marginTop: 4 }}>{catalogue.name} · <RiskBadge risk={capability.risk} /></p>
      <div className="note"><b>You are requesting:</b> {option}</div>
      {failure && <div style={{ marginTop: 12 }}><ErrorNote message={failure} /></div>}
      {managerOnly && <div style={{ marginTop: 12 }}><ErrorNote message="Only managers (L1 or L2) and platform admins can raise joiner and leaver requests." /></div>}

      {lifecycle === "JOIN" && (
        <>
          <div className="row">
            <div>
              <label className="f" htmlFor="pname">Full name <i>*</i></label>
              <input className="fld" id="pname" value={personName} onChange={(e) => setPersonName(e.target.value)} placeholder="For example Priya Nair" autoComplete="off" />
              <FieldError text={errors.pname} />
            </div>
            <div>
              <label className="f" htmlFor="ptitle">Job title <i>*</i></label>
              <input className="fld" id="ptitle" value={personTitle} onChange={(e) => setPersonTitle(e.target.value)} placeholder="For example Software Engineer" autoComplete="off" />
              <FieldError text={errors.ptitle} />
            </div>
          </div>
          <div className="row">
            <div>
              <label className="f" htmlFor="pteam">Team <i>*</i></label>
              <select className="fld" id="pteam" value={team} onChange={(e) => setTeam(e.target.value)}>
                {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              <FieldError text={errors.pteam} />
            </div>
            <div>
              <label className="f" htmlFor="pdate">Start date <i>*</i></label>
              <input className="fld" id="pdate" type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} />
              <FieldError text={errors.pdate} />
            </div>
          </div>
          <div className="hint">On the start date they are added to the team, so they can sign in, and get accounts and mailbox, baseline groups and MFA. A date today runs as soon as the request is approved.</div>
        </>
      )}
      {lifecycle === "LEAVE" && (
        <>
          <div className="row">
            <div>
              <label className="f" htmlFor="pleaver">Employee leaving <i>*</i></label>
              <select className="fld" id="pleaver" value={leaver} onChange={(e) => setLeaver(e.target.value)}>
                <option value="">Choose…</option>
                {leavers.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.title}</option>)}
              </select>
              <FieldError text={errors.pleaver} />
            </div>
            <div>
              <label className="f" htmlFor="pdate">Last working day <i>*</i></label>
              <input className="fld" id="pdate" type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} />
              <FieldError text={errors.pdate} />
            </div>
          </div>
          <div className="hint">On that day all their access is revoked, they can no longer sign in, their open requests are cancelled, their approvals move to the next approver and their manager is told.</div>
        </>
      )}

      {opa && (config.error ? <ErrorNote message={config.error} onRetry={config.reload} />
        : !form || !config.data ? <Loading message="Loading what OPA holds today…" />
        : <OpaFields form={form} config={config.data} errors={errors} onChange={setOpaForm} />)}
      <FieldError text={errors.opa} />

      <label className="f" htmlFor="just">Justification <i>*</i></label>
      <textarea className="fld" id="just" placeholder="Why do you need this?" value={justification} onChange={(e) => setJustification(e.target.value)} />
      <FieldError text={errors.just} />

      {!opa && !lifecycle && (
        <>
          <label className="f" htmlFor="dtype">Duration <i>*</i></label>
          <select className="fld" id="dtype" value={timed ? "timed" : "perm"} onChange={(e) => setTimed(e.target.value === "timed")}>
            <option value="timed">For a period</option>
            <option value="perm">Permanent access</option>
          </select>
          {timed && (
            <>
              <div className="row" style={{ marginTop: 10 }}>
                <div>
                  <label className="f" htmlFor="mo" style={{ marginTop: 0 }}>Months</label>
                  <select className="fld" id="mo" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                    {MONTHS.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </div>
                <div>
                  <label className="f" htmlFor="dy" style={{ marginTop: 0 }}>Days</label>
                  <select className="fld" id="dy" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                    {DAYS.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </div>
              </div>
              <div className="hint">Use 0 months to ask for a few days, for example 10 or 20 days.</div>
            </>
          )}
          <FieldError text={errors.dur} />
        </>
      )}

      <label className="f" htmlFor="bk">Backup owner <i>*</i></label>
      <input className="fld" id="bk" list="emps" value={backup} onChange={(e) => setBackup(e.target.value)} placeholder="Type a colleague's name" autoComplete="off" />
      <datalist id="emps">{people.filter((p) => p.id !== user).map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <FieldError text={errors.bk} />
      <div className="hint">Mandatory. Someone other than you who can take over this access.</div>

      <span className="lab">Approval chain</span>
      <div className="chain">
        {chain.map((s, i) => (
          <span key={s.level} style={{ display: "contents" }}>
            {i > 0 && <span className="mut">&rarr;</span>}
            <span className="step"><b>{s.level}</b> {displayUsers(s.who)}</span>
          </span>
        ))}
      </div>
      <div className="hint">Decided by OPA from your team. Approvers who are away are skipped automatically.</div>

      <div className="mact">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={() => void submit()} disabled={busy || managerOnly}>{busy ? <span className="spin" /> : null}Submit request</button>
      </div>
    </Modal>
  );
}

