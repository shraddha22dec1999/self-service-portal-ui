import { useState } from "react";
import { bffApi } from "../../bff/api";
import { dayLabel, getErrorMessage } from "../../core/format";
import { currentPeople, displayUser, displayUsers, people } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { ErrorNote, FieldError, Loading, Modal, RiskBadge, useLoad } from "../../core/ui";
import type { JourneyPlan } from "../../bff/types";
import type { Capability } from "../catalogue/types";
import { requestApi } from "./api";
import { OpaFields, buildOpaChange, initialOpaForm, type OpaForm, type OpaKind } from "./OpaFields";

const MONTHS = Array.from({ length: 25 }, (_, i) => i);
const DAYS = Array.from({ length: 31 }, (_, i) => i);
const LAPTOPS = ["Windows laptop", "MacBook"];
const LOCATIONS = ["London office", "Hybrid (London)", "Remote (UK)"];

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDay(d);
};

/**
 * Raise a request for one option of a capability card. For the "OPA Configurations" card it also
 * collects the OPA change, which provisioning publishes to OPA once the request is approved.
 */
export function RequestModal({ catalogue, capability, option, opa, onClose }: {
  catalogue: { id: string; name: string };
  capability: Capability;
  option: string;
  /** Set for OPA configuration changes. `pick` preselects a catalogue, menu or team. */
  opa?: { kind: OpaKind; pick?: string };
  onClose: () => void;
}) {
  const { user, me, data, reloadData, toast, go } = usePortal();
  const [justification, setJustification] = useState("");
  const [timed, setTimed] = useState(true);
  const [months, setMonths] = useState(0);
  const [days, setDays] = useState(30);
  const [backup, setBackup] = useState("");
  const [directoryGroupName, setDirectoryGroupName] = useState("");
  const [directoryGroupDescription, setDirectoryGroupDescription] = useState("");
  const [directoryTargetUser, setDirectoryTargetUser] = useState("");
  const [directoryRequiredKts, setDirectoryRequiredKts] = useState("");
  const [lastWorkingDay, setLastWorkingDay] = useState("");
  // HR registered the start date; the joiner can still correct it on the form.
  const [startDate, setStartDate] = useState(me.person?.startDate ?? "");
  const [jobTitle, setJobTitle] = useState(me.person?.title ?? "");
  const [workLocation, setWorkLocation] = useState(LOCATIONS[0]);
  const [equipment, setEquipment] = useState(LAPTOPS[0]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const config = useLoad(() => (opa ? bffApi.opa(user) : Promise.resolve(null)), [opa?.kind]);
  const [opaForm, setOpaForm] = useState<OpaForm | null>(null);
  const form = opaForm ?? (opa && config.data ? initialOpaForm(opa.kind, config.data, opa.pick) : null);
  const groupCreate = capability.name === "Create an AD group" && option !== "Change group owner";
  const groupOwnerChange = capability.name === "Create an AD group" && option === "Change group owner";
  const memberChange = capability.name === "Add member to AD group";
  const joinerJourney = capability.name === "Joiner journey";
  const leaverJourney = capability.name === "Leaver journey";
  const lifecycleAction = joinerJourney || leaverJourney;
  const plan = useLoad(() => (lifecycleAction ? bffApi.journeyPlan(user, joinerJourney ? "joiner" : "leaver") : Promise.resolve(null)),
    [lifecycleAction, joinerJourney]);
  const backupPerson = people.find((p) => p.id === backup.trim() || p.name.toLowerCase() === backup.trim().toLowerCase());
  const activeAccess = data.mine.filter((r) => r.requester === user && (r.status === "ACTIVE" || r.status === "PROVISIONING")
    && r.capability !== "Joiner journey" && r.capability !== "Leaver journey");
  const waitingAccess = data.mine.filter((r) => r.requester === user && r.status === "PENDING_APPROVAL"
    && r.capability !== "Leaver journey");
  const directoryAction = groupCreate || groupOwnerChange || memberChange;
  const targetedAction = directoryAction;
  const removeMember = memberChange && option === "Remove a member";
  const durationAllowed = !opa && !groupCreate && !groupOwnerChange && !removeMember && !lifecycleAction;
  const forceTimed = memberChange && option === "Add a member for a limited time";
  const duplicate = opa ? undefined : data.mine.find((request) => {
    if (request.requester !== user || request.catalogueId !== catalogue.id
        || request.capability !== capability.name || request.option !== option) return false;
    const stillOpen = request.status === "PENDING_APPROVAL" || request.status === "PROVISIONING"
      || (request.status === "ACTIVE" && (!request.expiresAt || Date.parse(request.expiresAt) > Date.now()));
    if (!stillOpen) return false;
    const normalize = (value: string | null) => value?.trim().toLowerCase() ?? "";
    return normalize(request.directoryGroupName) === normalize(directoryAction ? directoryGroupName : null)
      && normalize(request.directoryTargetUser) === normalize(targetedAction ? directoryTargetUser : null);
  });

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
    if (groupCreate && !directoryGroupName.trim()) errs.group = "Enter the new group name.";
    if (groupCreate && !directoryGroupDescription.trim()) errs.groupDescription = "Enter a group description.";
    if ((groupOwnerChange || memberChange) && !directoryGroupName.trim()) errs.group = "Enter the AD group name.";
    if ((groupOwnerChange || memberChange) && !directoryTargetUser.trim()) errs.targetUser = "Enter the target username.";
    if (joinerJourney) {
      const today = isoDay(new Date());
      if (!startDate) errs.startDate = "Choose your start date.";
      else if (startDate < addDays(today, -30) || startDate > addDays(today, 180))
        errs.startDate = "Start date must be within 30 days before or 180 days after today.";
      if (!jobTitle.trim()) errs.jobTitle = "Enter your job title.";
    }
    if (leaverJourney && !lastWorkingDay) errs.lastWorkingDay = "Choose your last working day.";
    if (leaverJourney && lastWorkingDay && lastWorkingDay < new Date().toISOString().slice(0, 10))
      errs.lastWorkingDay = "Last working day cannot be in the past.";
    if (durationAllowed && timed && months === 0 && days === 0) errs.dur = "Choose at least 1 day or 1 month, or select permanent access.";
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
        permanent: opa || groupCreate || groupOwnerChange || removeMember || joinerJourney ? true : !timed,
        months: opa || groupCreate || groupOwnerChange || removeMember || lifecycleAction || !timed ? 0 : months,
        days: opa || groupCreate || groupOwnerChange || removeMember || lifecycleAction || !timed ? 0 : days,
        ...(directoryAction ? {
          directoryGroupName: directoryGroupName.trim(),
          ...(groupCreate ? {
            directoryGroupDescription: directoryGroupDescription.trim(),
            directoryRequiredKts: [...new Set(directoryRequiredKts.split(/\r?\n/).map((kt) => kt.trim()).filter(Boolean))],
          } : {}),
          ...((groupOwnerChange || memberChange) ? { directoryTargetUser: directoryTargetUser.trim() } : {}),
        } : {}),
        ...(leaverJourney ? { lastWorkingDay } : {}),
        ...(joinerJourney ? { joiner: { startDate, jobTitle: jobTitle.trim(), workLocation, equipment } } : {}),
        ...(change ? { opaPath: change.path, opaValue: change.value } : {}),
      });
      await reloadData();
      onClose();
      go({ page: "requests" });
      toast(`${created.id} submitted. Approvers have been notified`);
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
      {duplicate && <div className="note" role="status">
        This access is already covered by {duplicate.id}. You can request it again after that request is closed or expires.
      </div>}
      {failure && <div style={{ marginTop: 12 }}><ErrorNote message={failure} /></div>}

      {opa && (config.error ? <ErrorNote message={config.error} onRetry={config.reload} />
        : !form || !config.data ? <Loading message="Loading what OPA holds today…" />
        : <OpaFields form={form} config={config.data} errors={errors} onChange={setOpaForm} />)}
      <FieldError text={errors.opa} />

      {directoryAction && (
        <div className="pc" style={{ marginTop: 16 }}>
          <h3>Directory request details</h3>
          <p className="hint">Approved changes affect only the local directory simulator. No AD, Intune, or PeopleHub connection is configured.</p>
          <label className="f" htmlFor="directory-group">AD group name <i>*</i></label>
          <input className="fld" id="directory-group" value={directoryGroupName}
            onChange={(e) => setDirectoryGroupName(e.target.value)} autoComplete="off" />
          <FieldError text={errors.group} />
          {groupCreate && (
            <>
              <label className="f" htmlFor="directory-description">Description <i>*</i></label>
              <textarea className="fld" id="directory-description" value={directoryGroupDescription}
                onChange={(e) => setDirectoryGroupDescription(e.target.value)} />
              <FieldError text={errors.groupDescription} />
              <label className="f" htmlFor="directory-kts">Required KTs (one per line)</label>
              <textarea className="fld" id="directory-kts" value={directoryRequiredKts}
                onChange={(e) => setDirectoryRequiredKts(e.target.value)} placeholder="Leave blank if no KT is required" />
              <div className="hint">Membership requests are blocked until every listed KT is recorded complete.</div>
            </>
          )}

          {(groupOwnerChange || memberChange) && (
            <>
              <label className="f" htmlFor="directory-target-user">
                {groupOwnerChange ? "New owner username" : "Employee username"} <i>*</i>
              </label>
              <input className="fld" id="directory-target-user" value={directoryTargetUser}
                onChange={(e) => setDirectoryTargetUser(e.target.value)} autoComplete="off" />
              <FieldError text={errors.targetUser} />
              {memberChange && <div className="hint">Use the same form for a new joiner or an existing employee.</div>}
            </>
          )}
        </div>
      )}

      {lifecycleAction && (
        <div className="pc" style={{ marginTop: 16 }}>
          <h3>{joinerJourney ? "Your joining details" : "Your resignation"}</h3>
          <p className="hint">
            {joinerJourney
              ? "You are raising this for your own onboarding. Once your manager approves, the portal raises your access requests and books your knowledge transfers (KTs)."
              : "You are raising this for your own resignation. All your access is removed automatically at the end of your last working day."}
          </p>
          {joinerJourney && me.employment !== "joining" && (
            <div className="note" role="status">The people register does not list you as a new joiner, so OPA will refuse this request.</div>
          )}
          {joinerJourney && (
            <>
              <div className="row">
                <div>
                  <label className="f" htmlFor="start-date">Start date <i>*</i></label>
                  <input className="fld" id="start-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  <FieldError text={errors.startDate} />
                </div>
                <div>
                  <label className="f" htmlFor="job-title">Job title <i>*</i></label>
                  <input className="fld" id="job-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
                  <FieldError text={errors.jobTitle} />
                </div>
              </div>
              <div className="row">
                <div>
                  <label className="f" htmlFor="work-location">Work location <i>*</i></label>
                  <select className="fld" id="work-location" value={workLocation} onChange={(e) => setWorkLocation(e.target.value)}>
                    {LOCATIONS.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </div>
                <div>
                  <label className="f" htmlFor="equipment">Laptop <i>*</i></label>
                  <select className="fld" id="equipment" value={equipment} onChange={(e) => setEquipment(e.target.value)}>
                    {LAPTOPS.map((x) => <option key={x}>{x}</option>)}
                  </select>
                </div>
              </div>
            </>
          )}
          {leaverJourney && (
            <>
              <label className="f" htmlFor="last-working-day">Last working day <i>*</i></label>
              <input className="fld" id="last-working-day" type="date" value={lastWorkingDay}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setLastWorkingDay(e.target.value)} />
              <FieldError text={errors.lastWorkingDay} />
            </>
          )}
          <JourneyPreview joiner={joinerJourney} plan={plan} startDate={startDate} lastWorkingDay={lastWorkingDay}
            equipment={equipment} backup={backupPerson?.id} managers={me.l1}
            activeCount={activeAccess.length} waitingCount={waitingAccess.length} />
        </div>
      )}

      <label className="f" htmlFor="just">Justification <i>*</i></label>
      <textarea className="fld" id="just" placeholder="Why do you need this?" value={justification} onChange={(e) => setJustification(e.target.value)} />
      <FieldError text={errors.just} />

      {durationAllowed && (
        <>
          {!forceTimed && (
            <>
              <label className="f" htmlFor="dtype">Duration <i>*</i></label>
              <select className="fld" id="dtype" value={timed ? "timed" : "perm"} onChange={(e) => setTimed(e.target.value === "timed")}>
                <option value="timed">For a period</option>
                <option value="perm">Permanent access</option>
              </select>
            </>
          )}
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
      <datalist id="emps">{currentPeople().filter((p) => p.id !== user).map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <FieldError text={errors.bk} />
      <div className="hint">{leaverJourney
        ? "Mandatory. The colleague who takes over your work. They attend your handover KTs."
        : "Mandatory. Someone other than you who can take over this access."}</div>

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
        <button className="btn" onClick={() => void submit()} disabled={busy || !!duplicate}>{busy ? <span className="spin" /> : null}Submit request</button>
      </div>
    </Modal>
  );
}

/** What the journey will do once approved, from OPA's onboarding or offboarding plan. */
function JourneyPreview({ joiner, plan, startDate, lastWorkingDay, equipment, backup, managers, activeCount, waitingCount }: {
  joiner: boolean;
  plan: ReturnType<typeof useLoad<JourneyPlan | null>>;
  startDate: string;
  lastWorkingDay: string;
  equipment: string;
  backup: string | undefined;
  managers: string[];
  activeCount: number;
  waitingCount: number;
}) {
  if (plan.error) return <ErrorNote message={plan.error} onRetry={plan.reload} />;
  if (!plan.data) return <Loading message="Loading your plan…" />;
  const p = plan.data;
  const base = joiner ? startDate : lastWorkingDay;
  const trainerOf = (t: string) => t === "manager" ? displayUsers(managers.slice(0, 1)) || "Your manager"
    : t === "leaver" ? "You" : displayUser(t);
  const when = (day: number) => base ? dayLabel(addDays(base, day))
    : joiner ? `Day ${day + 1}` : day === 0 ? "Last working day" : `${-day} days before your last day`;
  return (
    <div style={{ marginTop: 14 }}>
      <span className="lab">What happens after approval</span>
      {joiner ? (
        <>
          <p className="hint" style={{ marginTop: 4 }}>These requests are raised for you and approved by your journey ({p.teams.join(", ") || "firm-wide"} plan):</p>
          <ul className="plan">
            {p.access.map((a, i) => (
              <li key={i}><b>{a.capability}</b>: {a.choice === "equipment" ? equipment : a.option}{a.group ? ` (${a.group})` : ""}</li>
            ))}
          </ul>
        </>
      ) : (
        <ul className="plan">
          <li>Your {activeCount} active access item{activeCount === 1 ? "" : "s"} and your group memberships are removed at the end of your last working day.</li>
          <li>{waitingCount ? `${waitingCount} request${waitingCount === 1 ? "" : "s"} still waiting for approval will be cancelled then.` : "Requests still waiting for approval then will be cancelled."}</li>
        </ul>
      )}
      <span className="lab">{joiner ? "Knowledge transfers booked for you" : `Handover KTs ${backup ? `with ${displayUser(backup)}` : "with your backup owner"}`}</span>
      {p.kts.length ? (
        <div className="tw"><table>
          <thead><tr><th>KT</th><th>{joiner ? "Trainer" : "Run by"}</th><th>When</th></tr></thead>
          <tbody>{p.kts.map((k) => <tr key={k.name}><td>{k.name}</td><td>{trainerOf(k.trainer)}</td><td>{when(k.day)}</td></tr>)}</tbody>
        </table></div>
      ) : <p className="mut">No KTs in your plan.</p>}
    </div>
  );
}
