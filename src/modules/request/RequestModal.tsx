import { useState } from "react";
import { bffApi } from "../../bff/api";
import { getErrorMessage } from "../../core/format";
import { displayUser, displayUsers, people, teams } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { ErrorNote, FieldError, Loading, Modal, RiskBadge, useLoad } from "../../core/ui";
import type { Capability } from "../catalogue/types";
import { requestApi } from "./api";
import { OpaFields, buildOpaChange, initialOpaForm, type OpaForm, type OpaKind } from "./OpaFields";
import { lifecycleOf } from "./lifecycle";
import { RepositoryPicker } from "./RepositoryPicker";
import { CLOUD_CATALOGUE, cloudCard, cloudHint, isCloudAccess } from "./cloudForms";
import { PRODUCT_CATALOGUE, PRODUCT_TEAM, productFieldsFor, roleGroupFor } from "./productForms";
import { provisioningApi } from "../provisioning/api";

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
  const { user, me, data, reloadData, toast, go } = usePortal();
  const [justification, setJustification] = useState("");
  const [timed, setTimed] = useState(true);
  const [months, setMonths] = useState(0);
  const [days, setDays] = useState(30);
  const [targetUser, setTargetUser] = useState(user);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [backup, setBackup] = useState("");
  const [directoryGroupName, setDirectoryGroupName] = useState("");
  const [directoryGroupDescription, setDirectoryGroupDescription] = useState("");
  const [directoryTargetUser, setDirectoryTargetUser] = useState("");
  const [directoryRequiredKts, setDirectoryRequiredKts] = useState("");
  const [lastWorkingDay, setLastWorkingDay] = useState("");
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
  const directoryAction = groupCreate || groupOwnerChange || memberChange;
  const targetedAction = directoryAction;
  const removeMember = memberChange && option === "Remove a member";
  const productCatalogue = catalogue.id === PRODUCT_CATALOGUE;
  const cloudCatalogue = catalogue.id === CLOUD_CATALOGUE;
  const inventory = useLoad(() => (cloudCatalogue ? provisioningApi.cloud(user) : Promise.resolve(null)), [user, cloudCatalogue]);
  const cloud = cloudCatalogue ? cloudCard(capability.name, option, inventory.data) : null;
  // These requests can be raised for someone else.
  const onBehalf = productCatalogue || (cloudCatalogue && isCloudAccess(capability.name));
  const cardFields = cloud?.fields ?? (productCatalogue ? productFieldsFor(capability.name, option) : []);
  const cardHint = cloud ? cloudHint(capability.name, option) : null;
  const roleGroup = productCatalogue ? roleGroupFor(capability.name, option) : null;
  // Only access and keys run out. Creating a space or running a workflow has no end date.
  const fixedDuration = cloud?.timing === "none" || (productCatalogue && !roleGroup
    && !(capability.name === "Request an API key" && option !== "Revoke a key"));
  const groups = useLoad(() => (roleGroup ? provisioningApi.productGroups(user) : Promise.resolve([])), [roleGroup]);
  const groupAdmin = groups.data?.find((g) => g.name === roleGroup)?.owner;
  const durationAllowed = !opa && !groupCreate && !groupOwnerChange && !removeMember && !lifecycleAction && !fixedDuration;
  const forceTimed = cloud?.timing === "required" || (memberChange && option === "Add a member for a limited time");
  const selectedTarget = people.find((person) => person.id === targetUser);
  const duplicate = opa ? undefined : data.mine.find((request) => {
    if (request.requester !== user || request.catalogueId !== catalogue.id
        || request.capability !== capability.name || request.option !== option
        || request.targetUser !== (onBehalf ? targetUser : null)) return false;
    const stillOpen = request.status === "PENDING_APPROVAL" || request.status === "PROVISIONING"
      || (request.status === "ACTIVE" && (!request.expiresAt || Date.parse(request.expiresAt) > Date.now()));
    if (!stillOpen) return false;
    const normalize = (value: string | null) => value?.trim().toLowerCase() ?? "";
    const sameDetails = Object.keys(request.details ?? {}).length === Object.keys(details).length
      && Object.entries(details).every(([key, value]) => request.details?.[key] === value);
    return normalize(request.directoryGroupName) === normalize(directoryAction ? directoryGroupName : productCatalogue ? request.directoryGroupName : null)
      && normalize(request.directoryTargetUser) === normalize(targetedAction ? directoryTargetUser : productCatalogue ? targetUser : null)
      && sameDetails;
  });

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
  const chain = roleGroup ? [{ level: "Group admin", who: groupAdmin ? [groupAdmin] : [] }]
    : merged ? [{ level: "L1 + L2", who: l1 }] : [{ level: "L1", who: l1 }, { level: "L2", who: l2 }];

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
    if (groupCreate && !directoryGroupName.trim()) errs.group = "Enter the new group name.";
    if (groupCreate && !directoryGroupDescription.trim()) errs.groupDescription = "Enter a group description.";
    if ((groupOwnerChange || memberChange) && !directoryGroupName.trim()) errs.group = "Enter the AD group name.";
    if ((groupOwnerChange || memberChange) && !directoryTargetUser.trim()) errs.targetUser = "Enter the target username.";
    if (leaverJourney && !lastWorkingDay) errs.lastWorkingDay = "Choose your last working day.";
    if (leaverJourney && lastWorkingDay && lastWorkingDay < new Date().toISOString().slice(0, 10))
      errs.lastWorkingDay = "Last working day cannot be in the past.";
    if (onBehalf && !people.some((person) => person.id === targetUser && !person.left))
      errs.targetUser = "Choose an active employee.";
    for (const field of cardFields) {
      const value = details[field.key]?.trim();
      if (!value) errs[field.key] = field.empty && !field.choices?.length ? field.empty : "This is required.";
      else if (field.pattern && !field.pattern.test(value)) errs[field.key] = field.problem ?? "Check this value.";
    }
    if (details.projectKey?.trim() && !/^[A-Z][A-Z0-9]{1,9}$/.test(details.projectKey.trim()))
      errs.projectKey = "Use 2-10 capital letters or digits, starting with a letter.";
    if (durationAllowed && !lifecycle && timed && months === 0 && days === 0) errs.dur = "Choose at least 1 day or 1 month, or select permanent access.";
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
        permanent: opa || lifecycle || groupCreate || groupOwnerChange || removeMember || joinerJourney || !durationAllowed ? true : !timed,
        months: opa || lifecycle || groupCreate || groupOwnerChange || removeMember || lifecycleAction || !durationAllowed || !timed ? 0 : months,
        days: opa || lifecycle || groupCreate || groupOwnerChange || removeMember || lifecycleAction || !durationAllowed || !timed ? 0 : days,
        ...(onBehalf ? { targetUser } : {}),
        ...(cardFields.length ? { details } : {}),
        ...(directoryAction ? {
          directoryGroupName: directoryGroupName.trim(),
          ...(groupCreate ? {
            directoryGroupDescription: directoryGroupDescription.trim(),
            directoryRequiredKts: [...new Set(directoryRequiredKts.split(/\r?\n/).map((kt) => kt.trim()).filter(Boolean))],
          } : {}),
          ...((groupOwnerChange || memberChange) ? { directoryTargetUser: directoryTargetUser.trim() } : {}),
        } : {}),
        ...(leaverJourney ? { lastWorkingDay } : {}),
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
      {duplicate && <div className="note" role="status">
        This access is already covered by {duplicate.id}. You can request it again after that request is closed or expires.
      </div>}
      {failure && <div style={{ marginTop: 12 }}><ErrorNote message={failure} /></div>}
      {managerOnly && <div style={{ marginTop: 12 }}><ErrorNote message="Only managers (L1 or L2) and platform admins can raise joiner and leaver requests." /></div>}

      {onBehalf && (
        <div className="pc" style={{ marginTop: 16 }}>
          <label className="f" htmlFor="target-user">{option === "Revoke access" || option === "Change a role" ? "Whose access?" : "On behalf of whom?"} <i>*</i></label>
          <select className="fld" id="target-user" value={targetUser} onChange={(e) => setTargetUser(e.target.value)}>
            <option value="">Choose an active employee…</option>
            {people.filter((person) => !person.left).map((person) => (
              <option key={person.id} value={person.id}>{person.name} · {person.title}</option>
            ))}
          </select>
          <FieldError text={errors.targetUser} />
          {productCatalogue && selectedTarget?.teamIds?.includes(PRODUCT_TEAM) && (
            <p className="hint">
              Everyone in Product already has read access to Product repositories, Jira and Confluence.
              Request more only when it is needed.
            </p>
          )}
          {roleGroup && (
            <p className="hint">This request changes membership in the local AD/Entra simulator after the group admin approves it; no external directory is connected.</p>
          )}
        </div>
      )}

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
          {team === "app_engg" && <div className="hint">Product recommendation: the new joiner also receives read access to Product repositories, Jira, and Confluence in the local access simulator.</div>}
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

      {cloudCatalogue && inventory.error && <ErrorNote message={inventory.error} onRetry={inventory.reload} />}
      {cardFields.length > 0 && (
        <div className="pc" style={{ marginTop: 16 }}>
          <h3>Request details</h3>
          {cardHint && <p className="hint">{cardHint}</p>}
          {cardFields.map((field) => (
            <div key={field.key}>
              <label className="f" id={`product-${field.key}-label`} htmlFor={field.repositories ? undefined : `product-${field.key}`}>{field.label} <i>*</i></label>
              {field.repositories ? (
                <RepositoryPicker labelledBy={`product-${field.key}-label`} value={details[field.key] ?? ""}
                  onChange={(value) => setDetails((current) => ({ ...current, [field.key]: value }))} />
              ) : field.empty && inventory.data && !field.choices?.length ? (
                <p className="hint" id={`product-${field.key}`}>{field.empty}</p>
              ) : field.choices ? (
                <select className="fld" id={`product-${field.key}`} value={details[field.key] ?? ""}
                  onChange={(e) => setDetails((current) => ({ ...current, [field.key]: e.target.value }))}>
                  <option value="">Choose…</option>
                  {field.choices.map((choice) => <option key={choice}>{choice}</option>)}
                </select>
              ) : field.multiline ? (
                <textarea className="fld" id={`product-${field.key}`} placeholder={field.placeholder} value={details[field.key] ?? ""}
                  onChange={(e) => setDetails((current) => ({ ...current, [field.key]: e.target.value }))} />
              ) : (
                <input className="fld" id={`product-${field.key}`} value={details[field.key] ?? ""}
                  onChange={(e) => setDetails((current) => ({ ...current, [field.key]: e.target.value }))}
                  autoComplete="off" placeholder={field.placeholder} />
              )}
              <FieldError text={errors[field.key]} />
            </div>
          ))}
        </div>
      )}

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
          <h3>{joinerJourney ? "Your joiner request" : "Your resignation"}</h3>
          <p className="hint">
            {joinerJourney
              ? "You are raising this request for your own onboarding."
              : "You are raising this request for your own resignation. Access will be removed automatically on your last working day."}
          </p>
          {leaverJourney && (
            <>
              <label className="f" htmlFor="last-working-day">Last working day <i>*</i></label>
              <input className="fld" id="last-working-day" type="date" value={lastWorkingDay}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setLastWorkingDay(e.target.value)} />
              <FieldError text={errors.lastWorkingDay} />
            </>
          )}
        </div>
      )}

      <label className="f" htmlFor="just">Justification <i>*</i></label>
      <textarea className="fld" id="just" placeholder="Why do you need this?" value={justification} onChange={(e) => setJustification(e.target.value)} />
      <FieldError text={errors.just} />

      {durationAllowed && !lifecycle && (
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
                  <select className="fld" id="mo" value={months} onChange={(e) => {
                    const next = Number(e.target.value);
                    setMonths(next);
                    if (next === 0 && days === 0) setDays(1);
                  }}>
                    {MONTHS.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </div>
                <div>
                  <label className="f" htmlFor="dy" style={{ marginTop: 0 }}>Days</label>
                  <select className="fld" id="dy" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                    {DAYS.map((x) => <option key={x} value={x} disabled={x === 0 && months === 0}>{x}</option>)}
                  </select>
                </div>
              </div>
              <div className="hint">Use 0 months to ask for a few days, for example 10 or 20 days. Months and days cannot both be 0.</div>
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
            <span className="step"><b>{s.level}</b> {displayUsers(s.who) || (roleGroup ? `of ${roleGroup}` : "")}</span>
          </span>
        ))}
      </div>
      <div className="hint">{!roleGroup ? `Decided by OPA from your team. Approvers who are away are skipped automatically.${onBehalf && targetUser !== user ? " Nobody approves their own access, so a platform admin steps in if it is for an approver." : ""}`
        : groupAdmin && (groupAdmin === user || groupAdmin === targetUser)
          ? `${displayUser(groupAdmin)} is the admin of ${roleGroup} but cannot approve their own request or access, so it goes to their manager.`
          : `The admin of ${roleGroup} is notified and must approve. If they are away it goes to their manager.`}</div>

      <div className="mact">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={() => void submit()} disabled={busy || managerOnly || !!duplicate}>{busy ? <span className="spin" /> : null}Submit request</button>
      </div>
    </Modal>
  );
}

