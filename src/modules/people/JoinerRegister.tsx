import { useState } from "react";
import { dayLabel, fmt, getErrorMessage } from "../../core/format";
import { displayUser, displayUsers, people } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { Empty, ErrorNote, FieldError, Loading, Modal, useLoad } from "../../core/ui";
import { peopleApi } from "./api";
import type { JoinerForm, PersonRecord, TeamSummary } from "./types";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const shift = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return iso(d);
};

/** Register a joiner, or change one who has not started. */
function JoinerModal({ record, teams, onClose, onDone }: {
  record: PersonRecord | null; teams: TeamSummary[]; onClose: () => void; onDone: (r: PersonRecord) => void;
}) {
  const { user } = usePortal();
  const [form, setForm] = useState<JoinerForm>(record
    ? { id: record.id, name: record.name, email: record.email ?? "", title: record.title, teams: record.teams, startDate: record.startDate ?? "" }
    : { id: "", name: "", email: "", title: "", teams: [], startDate: shift(14) });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<JoinerForm>) => setForm({ ...form, ...patch });
  const team = teams.find((t) => t.id === form.teams[0]);

  async function save() {
    const e: Record<string, string> = {};
    if (!record && !/^[a-z][a-z0-9._-]{1,63}$/.test(form.id.trim()))
      e.id = "Their sign-in username: lower-case letters, digits, dot, dash or underscore, starting with a letter.";
    if (!form.name.trim()) e.name = "Enter their full name.";
    if (!form.title.trim()) e.title = "Enter their job title.";
    if (!form.teams.length) e.teams = "Choose their team.";
    if (!form.startDate) e.startDate = "Choose their start date.";
    else if (form.startDate < shift(-30) || form.startDate > shift(180)) e.startDate = "Start date must be within 30 days before or 180 days after today.";
    if (form.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) e.email = "Enter a valid email address, or leave it blank.";
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    setFailure("");
    try {
      const body = { ...form, id: form.id.trim(), name: form.name.trim(), title: form.title.trim(), email: form.email.trim() };
      onDone(record ? await peopleApi.update(user, record.id, body) : await peopleApi.register(user, body));
    } catch (err) {
      setFailure(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <h2>{record ? `Change ${record.name}` : "Register a new joiner"}</h2>
      <p className="sub" style={{ marginTop: 4 }}>
        {record ? "Their manager and the joiner are told about a new start date or team." : "Once registered they can sign in and raise their own joiner journey. Their manager is notified."}
      </p>
      {failure && <div style={{ marginTop: 12 }}><ErrorNote message={failure} /></div>}
      <div className="row">
        <div>
          <label className="f" htmlFor="j-name">Full name <i>*</i></label>
          <input className="fld" id="j-name" value={form.name} onChange={(e) => set({ name: e.target.value })} />
          <FieldError text={errors.name} />
        </div>
        <div>
          <label className="f" htmlFor="j-id">Username <i>*</i></label>
          <input className="fld" id="j-id" value={form.id} disabled={!!record} autoComplete="off"
            onChange={(e) => set({ id: e.target.value.toLowerCase() })} placeholder="e.g. zoe.fernandes" />
          <FieldError text={errors.id} />
        </div>
      </div>
      <div className="row">
        <div>
          <label className="f" htmlFor="j-title">Job title <i>*</i></label>
          <input className="fld" id="j-title" value={form.title} onChange={(e) => set({ title: e.target.value })} />
          <FieldError text={errors.title} />
        </div>
        <div>
          <label className="f" htmlFor="j-email">Work email</label>
          <input className="fld" id="j-email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
          <FieldError text={errors.email} />
        </div>
      </div>
      <div className="row">
        <div>
          <label className="f" htmlFor="j-team">Team <i>*</i></label>
          <select className="fld" id="j-team" value={form.teams[0] ?? ""} onChange={(e) => set({ teams: e.target.value ? [e.target.value] : [] })}>
            <option value="">Choose a team</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <FieldError text={errors.teams} />
        </div>
        <div>
          <label className="f" htmlFor="j-start">Start date <i>*</i></label>
          <input className="fld" id="j-start" type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} />
          <FieldError text={errors.startDate} />
        </div>
      </div>
      {team && <div className="hint">Approvers for their journey: L1 {displayUsers(team.l1) || "none"}, L2 {displayUsers(team.l2) || "none"}.</div>}
      <div className="mact">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn" disabled={busy} onClick={() => void save()}>{busy ? <span className="spin" /> : null}{record ? "Save changes" : "Register joiner"}</button>
      </div>
    </Modal>
  );
}

function WithdrawModal({ record, onClose, onDone }: { record: PersonRecord; onClose: () => void; onDone: (r: PersonRecord) => void }) {
  const { user } = usePortal();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    if (!reason.trim()) {
      setError("Say why, for example \"Offer declined\".");
      return;
    }
    setBusy(true);
    try {
      onDone(await peopleApi.withdraw(user, record.id, reason.trim()));
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal onClose={onClose}>
      <h2>Withdraw {record.name}</h2>
      <p className="sub" style={{ marginTop: 4 }}>They drop out of their team, cannot start a joiner journey and no longer appear at sign-in. Their manager is told.</p>
      <label className="f" htmlFor="w-reason">Reason <i>*</i></label>
      <textarea className="fld" id="w-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
      <FieldError text={error} />
      <div className="mact">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn" disabled={busy} onClick={() => void save()}>Withdraw joiner</button>
      </div>
    </Modal>
  );
}

const SOURCE: Record<PersonRecord["source"], string> = { SEED: "Initial data", PORTAL: "Registered in the portal", PEOPLEHUB: "HR system" };

/** The People team's view of joiners: who is registered, when they start, and whether their journey has begun. */
export function JoinerRegister() {
  const { user, go, reloadData, toast } = usePortal();
  const records = useLoad(() => peopleApi.records(user), []);
  const teams = useLoad(() => peopleApi.teams(user), []);
  const [editing, setEditing] = useState<PersonRecord | "new" | null>(null);
  const [withdrawing, setWithdrawing] = useState<PersonRecord | null>(null);
  const [showAll, setShowAll] = useState(false);

  async function done(r: PersonRecord, message: string) {
    setEditing(null);
    setWithdrawing(null);
    records.reload();
    await reloadData();
    toast(message.replace("{name}", r.name));
  }

  if (records.error) return <ErrorNote message={records.error} onRetry={records.reload} />;
  if (!records.data || !teams.data) return teams.error ? <ErrorNote message={teams.error} onRetry={teams.reload} /> : <Loading />;
  const teamName = (id: string) => teams.data!.find((t) => t.id === id)?.name ?? id;
  const rows = records.data.filter((r) => showAll ? r.status === "JOINING" || r.status === "WITHDRAWN" : r.status === "JOINING")
    .sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? ""));
  const journeyOf = (id: string) => people.find((p) => p.id === id);

  return (
    <>
      <div className="acts" style={{ justifyContent: "space-between", margin: "0 0 14px" }}>
        <p className="mut" style={{ margin: 0 }}>
          The people register. Joiners registered here can sign in and raise their joiner journey; their team decides their approvers.
        </p>
        <div className="acts" style={{ margin: 0 }}>
          <button className="btn ghost sm" onClick={() => setShowAll(!showAll)}>{showAll ? "Hide withdrawn" : "Show withdrawn"}</button>
          <button className="btn sm" onClick={() => setEditing("new")}>Register a new joiner</button>
        </div>
      </div>
      {rows.length ? (
        <div className="tw"><table>
          <thead><tr><th>Joiner</th><th>Team</th><th>Start date</th><th>Journey</th><th>Record</th><th></th></tr></thead>
          <tbody>{rows.map((r) => {
            const j = journeyOf(r.id);
            const editable = r.status === "JOINING" && r.source !== "PEOPLEHUB";
            return (
              <tr key={r.id}>
                <td><b>{r.name}</b><br /><span className="mut">{r.title} · {r.id}{r.email ? ` · ${r.email}` : ""}</span></td>
                <td>{r.teams.map(teamName).join(", ")}</td>
                <td style={{ whiteSpace: "nowrap" }}>{dayLabel(r.startDate) || "—"}</td>
                <td>{r.status === "WITHDRAWN" ? <><span className="flag left">withdrawn</span><br /><span className="mut">{r.note}</span></>
                  : j?.joinerRequestId ? <button className="lnk" onClick={() => go({ page: "journeys", requestId: j.joinerRequestId! })}>
                    {j.joinerRequestId} · {j.joinerStatus === "PENDING_APPROVAL" ? "waiting for approval" : (j.joinerStatus ?? "").toLowerCase()}</button>
                  : <span className="flag">not started</span>}</td>
                <td><span className="mut">{SOURCE[r.source]}<br />{displayUser(r.updatedBy ?? r.createdBy)} · {fmt(r.updatedAt ?? r.createdAt)}</span></td>
                <td style={{ whiteSpace: "nowrap" }}>{editable && <>
                  <button className="btn ghost sm" onClick={() => setEditing(r)}>Change</button>{" "}
                  <button className="btn ghost sm" onClick={() => setWithdrawing(r)}>Withdraw</button>
                </>}{r.source === "PEOPLEHUB" && r.status === "JOINING" && <span className="mut">Change in the HR system</span>}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
      ) : <Empty title="No joiners registered">Register someone before their first day so they can raise their joiner journey.</Empty>}
      {editing && <JoinerModal record={editing === "new" ? null : editing} teams={teams.data} onClose={() => setEditing(null)}
        onDone={(r) => void done(r, editing === "new" ? "{name} registered. Their manager has been told" : "{name} updated")} />}
      {withdrawing && <WithdrawModal record={withdrawing} onClose={() => setWithdrawing(null)} onDone={(r) => void done(r, "{name} withdrawn")} />}
    </>
  );
}
