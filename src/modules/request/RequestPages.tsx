import { useState } from "react";
import { bffApi } from "../../bff/api";
import { dayLabel, durTxt, expTxt, fmt, getErrorMessage } from "../../core/format";
import { delegationCandidates, displayUser, displayUsers, humanize, people, titleOf } from "../../core/identity";
import { ROLE_SHORT, usePortal, type Page } from "../../core/portal";
import { Empty, ErrorNote, FieldError, Icon, Loading, Modal, RiskBadge, useLoad } from "../../core/ui";
import { notificationApi } from "../notification/api";
import { provisioningApi } from "../provisioning/api";
import { JoinerRegister } from "../people/JoinerRegister";
import { requestApi } from "./api";
import { Chain, Meta, StatusBadge, decisionLabel, durationOf } from "./parts";
import type { JourneyKt, JourneyView } from "../../bff/types";
import type { PortalRequest } from "./types";

type Action = { kind: "decide"; request: PortalRequest; decision: "APPROVED" | "REJECTED" } | { kind: "delegate"; request: PortalRequest };

/** Approve, reject and delegate dialogs. `onDone` runs after a successful change. */
function ActionModal({ action, onClose, onDone }: { action: Action; onClose: () => void; onDone: () => void }) {
  const { user, data, reloadData, toast } = usePortal();
  const r = action.request;
  const current = r.steps.find((s) => s.current);
  const [comment, setComment] = useState("");
  const [to, setTo] = useState(() => delegationCandidates.find((p) => p.id !== r.requester && !current?.assignees.includes(p.id))?.id ?? "");
  const [error, setError] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);

  async function confirm() {
    if (action.kind === "decide" && action.decision === "REJECTED" && !comment.trim()) {
      setError("Add a reason so the requester knows why.");
      return;
    }
    setBusy(true);
    setFailure("");
    try {
      if (action.kind === "decide") await requestApi.decide(user, r.id, action.decision, comment.trim());
      else await requestApi.delegate(user, r.id, to);
      const readResults = await Promise.allSettled(data.notifications
        .filter((n) => !n.read && n.approvalRequired && n.requestId === r.id)
        .map((n) => notificationApi.markRead(user, n.id)));
      const readFailure = readResults.find((result) => result.status === "rejected");
      await reloadData();
      onDone();
      onClose();
      const message = action.kind === "decide"
        ? `${r.id} ${decisionLabel(action.decision).toLowerCase()}`
        : `${r.id} delegated to ${displayUser(to)}`;
      toast(readFailure
        ? `${message}, but the approval notification could not be marked read: ${getErrorMessage(readFailure.reason)}`
        : message);
    } catch (e) {
      setFailure(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      {action.kind === "decide" ? (
        <>
          <h2>{action.decision === "APPROVED" ? "Approve" : "Reject"} {r.id}</h2>
          <p className="sub" style={{ marginTop: 4 }}>{r.capability}: {r.option} for {displayUser(r.requester)}</p>
          {failure && <div style={{ marginTop: 12 }}><ErrorNote message={failure} /></div>}
          <label className="f" htmlFor="comment">Comment {action.decision === "REJECTED" ? <i>*</i> : "(optional)"}</label>
          <textarea className="fld" id="comment" value={comment} onChange={(e) => setComment(e.target.value)} />
          <FieldError text={error} />
        </>
      ) : (
        <>
          <h2>Delegate {r.id}</h2>
          <p className="sub" style={{ marginTop: 4 }}>{r.capability}: {r.option} · currently {displayUsers(current?.assignees ?? [])}</p>
          {failure && <div style={{ marginTop: 12 }}><ErrorNote message={failure} /></div>}
          <label className="f" htmlFor="to">Delegate to <i>*</i></label>
          <select className="fld" id="to" value={to} onChange={(e) => setTo(e.target.value)}>
            {delegationCandidates.filter((p) => p.id !== r.requester && !current?.assignees.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="hint">Choose a colleague other than the requester. OPA checks the delegation.</div>
        </>
      )}
      <div className="mact">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={() => void confirm()} disabled={busy}>
          {action.kind === "decide" ? (action.decision === "APPROVED" ? "Approve" : "Reject") : "Delegate"}
        </button>
      </div>
    </Modal>
  );
}

/** Can this user decide the request now? Mirrors OPA: the current step's approvers or a super admin, never the requester. */
function canAct(r: PortalRequest, me: string, admin: boolean) {
  const cur = r.steps.find((s) => s.current);
  return r.status === "PENDING_APPROVAL" && r.requester !== me && !!cur && (admin || cur.assignees.includes(me));
}

function ActionButtons({ request, onAction }: { request: PortalRequest; onAction: (a: Action) => void }) {
  return (
    <div className="acts" style={{ margin: 0, flexWrap: "nowrap" }}>
      <button className="btn sm" onClick={() => onAction({ kind: "decide", request, decision: "APPROVED" })}>Approve</button>
      <button className="btn ghost sm" onClick={() => onAction({ kind: "decide", request, decision: "REJECTED" })}>Reject</button>
      <button className="btn ghost sm" onClick={() => onAction({ kind: "delegate", request })}>Delegate</button>
    </div>
  );
}

function useCancel() {
  const { user, reloadData, toast } = usePortal();
  return async (r: PortalRequest, after?: () => void) => {
    try {
      await requestApi.cancel(user, r.id);
      await reloadData();
      after?.();
      toast(`${r.id} cancelled`);
    } catch (e) {
      toast(getErrorMessage(e));
    }
  };
}

/** "Leaving 31 Dec" next to a requester who has resigned, so approvers can weigh it. */
function LeavingFlag({ request }: { request: PortalRequest }) {
  if (!request.requesterLeavingOn || request.capability === "Leaver journey") return null;
  return <span className="flag" title="The requester has resigned">Leaving {dayLabel(request.requesterLeavingOn)}</span>;
}

// ---- My requests -----------------------------------------------------------------------

const TABS = ["All", "Pending approval", "Active", "Rejected"] as const;

export function MyRequestsPage() {
  const { user, me, data, route, go } = usePortal();
  const [tab, setTab] = useState<(typeof TABS)[number]>("All");
  const [everyone, setEveryone] = useState(false);
  const admin = me.role === "admin";
  const all = useLoad(() => (everyone ? requestApi.list(user, "all") : Promise.resolve(null)), [everyone, data]);
  const cancel = useCancel();

  if (route.requestId) return <RequestDetailPage id={route.requestId} from="requests" />;
  const source = everyone ? all.data : data.mine;
  const rows = (source ?? []).filter((r) => tab === "All" || (tab === "Pending approval" && r.status === "PENDING_APPROVAL")
    || (tab === "Active" && (r.status === "ACTIVE" || r.status === "PROVISIONING")) || (tab === "Rejected" && r.status === "REJECTED"));

  return (
    <>
      <div className="ph">
        <div><h1>{everyone ? "All requests" : "My requests"}</h1><p className="lead">{everyone ? "Super admins can see every request." : "Requests you raised, or where you are the backup owner."}</p></div>
        {admin && <button className="btn ghost sm" onClick={() => setEveryone(!everyone)}>{everyone ? "Show only mine" : "Show everyone's requests"}</button>}
      </div>
      <div className="tabs">{TABS.map((t) => <button key={t} className={`tab ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>{t}</button>)}</div>
      {everyone && all.error ? <ErrorNote message={all.error} onRetry={all.reload} />
        : !source ? <Loading />
        : rows.length ? rows.map((r) => (
          <article key={r.id} className={`req ${r.status === "ACTIVE" || r.status === "PROVISIONING" ? "act" : r.status === "REJECTED" || r.status === "FAILED" ? "rej" : r.status === "PENDING_APPROVAL" || r.status === "PENDING_KT" ? "pend" : ""}`}>
            <div className="h"><b>{r.capability}: {r.option}</b><StatusBadge status={r.status} /></div>
            <div className="sub">{r.id} · <button className="lnk" onClick={() => go({ page: "requests", requestId: r.id })}>View details</button>
              {r.parentRequestId && <> · part of joiner journey {r.parentRequestId}</>}
              {r.closedByRequestId && <> · closed by leaver journey {r.closedByRequestId}</>}</div>
            <Meta request={r} />
            <p className="just">&ldquo;{r.justification}&rdquo;</p>
            <Chain request={r} />
            {r.status === "PENDING_APPROVAL" && r.requester === me.id && (
              <div className="acts"><button className="btn ghost sm" onClick={() => void cancel(r, all.reload)}>Cancel request</button></div>
            )}
          </article>
        )) : <Empty title="Nothing here yet">Open the Service Catalog to raise a request.</Empty>}
    </>
  );
}

// ---- Approvals ---------------------------------------------------------------------------

export function ApprovalsPage() {
  const { user, me, data, route, go } = usePortal();
  const [action, setAction] = useState<Action | null>(null);
  const decided = useLoad(() => requestApi.list(user, "decided"), [data]);

  if (route.requestId) return <RequestDetailPage id={route.requestId} from="approvals" />;
  const pending = data.approvals;
  const mineDecided = (decided.data ?? []).slice(0, 6);

  return (
    <>
      <div className="ph"><div><h1>Approval requests</h1><p className="lead">
        {me.role === "admin" ? "As a super admin you can decide any request except your own." : "Requests waiting for you. You cannot approve your own request."} Open View details to see everything about a request.
      </p></div></div>
      {pending.length ? (
        <div className="tw"><table>
          <thead><tr><th>Request</th><th>Requester</th><th>Catalogue</th><th>Risk</th><th>Waiting at</th><th>Submitted</th><th>Actions</th></tr></thead>
          <tbody>
            {pending.map((r) => {
              const cur = r.steps.find((s) => s.current);
              return (
                <tr key={r.id}>
                  <td><b>{r.capability}: {r.option}</b><br /><span className="mut">{r.id}</span> · <button className="lnk" onClick={() => go({ page: "approvals", requestId: r.id })}>View details</button></td>
                  <td>{displayUser(r.requester)}<LeavingFlag request={r} /></td>
                  <td>{r.catalogueName ?? r.catalogueId}</td>
                  <td><RiskBadge risk={r.risk} /></td>
                  <td>{cur?.level}<br /><span className="mut">{displayUsers(cur?.assignees ?? [])}</span></td>
                  <td style={{ whiteSpace: "nowrap" }}>{fmt(r.createdAt)}</td>
                  <td><ActionButtons request={r} onAction={setAction} /></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      ) : <Empty title="No requests waiting for you">New requests assigned to you appear here.</Empty>}
      {mineDecided.length > 0 && (
        <>
          <h2 style={{ margin: "28px 0 12px" }}>Decided by you</h2>
          <div className="tw"><table>
            <thead><tr><th>Request</th><th>Requester</th><th>Decision</th><th>When</th><th></th></tr></thead>
            <tbody>
              {mineDecided.map((r) => {
                const s = r.steps.find((x) => x.decidedBy === me.id);
                return (
                  <tr key={r.id}>
                    <td>{r.id} · {r.capability}: {r.option}</td>
                    <td>{displayUser(r.requester)}</td>
                    <td>{s?.decision ? decisionLabel(s.decision) : ""}</td>
                    <td>{fmt(s?.decidedAt)}</td>
                    <td><button className="lnk" onClick={() => go({ page: "approvals", requestId: r.id })}>View details</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </>
      )}
      {action && <ActionModal action={action} onClose={() => setAction(null)} onDone={decided.reload} />}
    </>
  );
}

// ---- Request details ------------------------------------------------------------------------

const BACK_LABEL: Partial<Record<Page, string>> = { requests: "My requests", approvals: "Approval requests", journeys: "People journeys" };

export function RequestDetailPage({ id, from }: { id: string; from: "requests" | "approvals" | "journeys" }) {
  const { user, me, go, reloadData, toast } = usePortal();
  const details = useLoad(() => bffApi.requestDetails(user, id), [id]);
  const [action, setAction] = useState<Action | null>(null);
  const cancel = useCancel();
  const back = <button className="back" onClick={() => go({ page: from })}><Icon name="back" size={16} /> Back to {BACK_LABEL[from]}</button>;

  if (details.error) return <>{back}<ErrorNote message={details.error} onRetry={details.reload} /></>;
  if (!details.data) return <>{back}<Loading message="Loading request…" /></>;
  const { request: r, activity, jobs, catalogue, requesterTeams, canRevoke, journey } = details.data;
  const open = (requestId: string) => go({ page: from, requestId });
  const cur = r.steps.find((s) => s.current);
  const pending = r.status === "PENDING_APPROVAL";
  const grant = jobs.find((j) => j.status === "SUCCEEDED");
  const person = (pid: string) => <>{displayUser(pid)} <span className="mut">{titleOf(pid)}</span></>;

  async function retry(jobId: number) {
    try {
      await provisioningApi.retryJob(user, jobId);
      await reloadData();
      details.reload();
      toast("Provisioning retried");
    } catch (e) {
      toast(getErrorMessage(e));
    }
  }

  async function revokeLeaver() {
    try {
      await requestApi.revokeLeaver(user, r.id);
      await reloadData();
      details.reload();
      toast("Leaver access revoked immediately");
    } catch (e) {
      toast(getErrorMessage(e));
    }
  }

  const canRevokeLeaver = canRevoke && r.status === "ACTIVE" && jobs.some((job) => job.status === "SUCCEEDED");

  return (
    <>
      {back}
      <div className="ph">
        <div><h1 style={{ fontSize: 26 }}>{r.capability}: {r.option}</h1><p className="sub" style={{ marginTop: 6 }}>{r.id}</p></div>
        <div><StatusBadge status={r.status} /></div>
      </div>
      {canAct(r, me.id, me.role === "admin") && <div className="acts" style={{ margin: "0 0 18px" }}><ActionButtons request={r} onAction={setAction} /></div>}
      {pending && r.requester === me.id && (
        <div className="acts" style={{ margin: "0 0 18px" }}><button className="btn ghost sm" onClick={() => void cancel(r, details.reload)}>Cancel request</button></div>
      )}
      {r.parentRequestId && <div className="note" style={{ margin: "0 0 18px" }}>Raised automatically by joiner journey{" "}
        <button className="lnk" onClick={() => open(r.parentRequestId!)}>{r.parentRequestId}</button>. The journey's approval covers it.</div>}
      {r.closedByRequestId && <div className="note" style={{ margin: "0 0 18px" }}>Closed by leaver journey{" "}
        <button className="lnk" onClick={() => open(r.closedByRequestId!)}>{r.closedByRequestId}</button>.</div>}
      {r.requesterLeavingOn && r.capability !== "Leaver journey" && r.status === "PENDING_APPROVAL" && (
        <div className="note" style={{ margin: "0 0 18px" }}>{displayUser(r.requester)} has resigned. Their last working day is {dayLabel(r.requesterLeavingOn)}; this request is cancelled then if it is still waiting.</div>
      )}
      {canRevokeLeaver && (
        <div className="acts" style={{ margin: "0 0 18px" }}>
          <button className="btn ghost sm" onClick={() => void revokeLeaver()}>Revoke access now</button>
        </div>
      )}
      <div className="pg">
        <div className="pc"><h3>Request</h3><dl className="kv">
          <dt>Catalogue</dt><dd>{r.catalogueName ?? catalogue?.name ?? r.catalogueId}</dd>
          <dt>Capability</dt><dd>{r.capability}</dd>
          <dt>Option</dt><dd>{r.option}</dd>
          {r.directoryGroupName && <><dt>AD group</dt><dd>{r.directoryGroupName}</dd></>}
          {r.directoryGroupDescription && <><dt>Group description</dt><dd>{r.directoryGroupDescription}</dd></>}
          {r.directoryTargetUser && <><dt>{r.capability === "Joiner journey" || r.capability === "Leaver journey"
            ? "Target employee" : "Target user"}</dt><dd>{r.directoryTargetUser}</dd></>}
          {r.directoryRequiredKts.length > 0 && <><dt>Required KTs</dt><dd>{r.directoryRequiredKts.join(", ")}</dd></>}
          {r.lastWorkingDay && <><dt>Last working day</dt><dd>{dayLabel(r.lastWorkingDay)}</dd></>}
          {r.joiner && <>
            <dt>Start date</dt><dd>{dayLabel(r.joiner.startDate)}</dd>
            <dt>Job title</dt><dd>{r.joiner.jobTitle}</dd>
            <dt>Work location</dt><dd>{r.joiner.workLocation}</dd>
            <dt>Laptop</dt><dd>{r.joiner.equipment}</dd>
          </>}
          <dt>Risk</dt><dd><RiskBadge risk={r.risk} /></dd>
          <dt>Duration</dt><dd>{durTxt(durationOf(r))}</dd>
          <dt>Expires</dt><dd>{r.status === "ACTIVE" ? (r.expiresAt
            ? new Date(r.expiresAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
            : grant?.expiresAt ? new Date(grant.expiresAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
              : expTxt(durationOf(r), r.decidedAt)) : "Not active yet"}</dd>
          {r.cmdbCiId && <><dt>CMDB CI</dt><dd>{r.cmdbUrl
            ? <a className="lnk" href={r.cmdbUrl} target="_blank" rel="noopener noreferrer">{r.cmdbCiId} &nearr;</a>
            : r.cmdbCiId}</dd></>}
          {r.freshserviceServiceItemId && <><dt>Freshservice item</dt><dd>{r.freshserviceUrl
            ? <a className="lnk" href={r.freshserviceUrl} target="_blank" rel="noopener noreferrer">{r.freshserviceServiceItemId} &nearr;</a>
            : r.freshserviceServiceItemId}</dd></>}
          <dt>Submitted</dt><dd>{fmt(r.createdAt)}</dd>
        </dl></div>
        <div className="pc"><h3>People</h3><dl className="kv">
          <dt>Requested by</dt><dd>{person(r.requester)}</dd>
          <dt>Team</dt><dd>{requesterTeams.join(", ") || "None"}</dd>
          <dt>Backup owner</dt><dd>{person(r.backupOwner)}</dd>
          <dt>Catalogue L1</dt><dd>{displayUser(catalogue?.l1) || "—"}</dd>
          <dt>Catalogue L2</dt><dd>{displayUser(catalogue?.l2) || "—"}</dd>
        </dl></div>
      </div>
      {journey && <JourneyPanel request={r} journey={journey} onOpen={open} onChanged={details.reload} />}
      <div className="pc"><h3>Justification</h3><p>{r.justification}</p></div>
      {r.opaPath && <div className="pc"><h3>OPA change</h3><p>Publishes <span className="mono">{r.opaPath}</span> to OPA{r.status === "ACTIVE" ? ". Applied." : " once approved."}</p></div>}
      <div className="pc"><h3>Approval chain</h3><div className="tw"><table>
        <thead><tr><th>Step</th><th>Approver</th><th>Status</th><th>Decided</th><th>Comment and notes</th></tr></thead>
        <tbody>
          {r.steps.map((s, i) => (
            <tr key={i}>
              <td>{s.level}</td>
              <td>{displayUsers(s.assignees)}</td>
              <td>{s.decision ? <span className={`badge ${s.decision === "APPROVED" ? "ok" : "high"}`}>{decisionLabel(s.decision)}</span>
                : s === cur && pending ? <span className="badge warn">Waiting</span> : <span className="badge gray">Not started</span>}</td>
              <td>{s.decidedAt ? fmt(s.decidedAt) + (s.decidedBy && !s.assignees.includes(s.decidedBy) ? ` by ${displayUser(s.decidedBy)}` : "") : ""}</td>
              <td>{[s.comment, humanize(s.note)].filter(Boolean).map((t, k) => <div key={k}>{t}</div>)}{!s.comment && !s.note && <span className="mut">None</span>}</td>
            </tr>
          ))}
        </tbody>
      </table></div></div>
      {jobs.length > 0 && (
        <div className="pc"><h3>Provisioning</h3><div className="tw"><table>
          <thead><tr><th>Job</th><th>Connector</th><th>Status</th><th>Message</th><th>When</th><th></th></tr></thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.id}>
                <td>#{j.id}</td><td>{j.connector}</td>
                <td><span className={`badge ${j.status === "SUCCEEDED" ? "ok" : j.status === "FAILED" ? "high" : j.status === "PENDING_KT" ? "warn" : "gray"}`}>
                  {j.status === "PENDING_KT" ? "Pending KT completion" : j.status}</span></td>
                <td>{humanize(j.message)}</td><td>{fmt(j.createdAt)}</td>
                <td>{j.status === "FAILED" && <button className="btn ghost sm" onClick={() => void retry(j.id)}>Retry</button>}</td>
              </tr>
            ))}
          </tbody>
        </table></div></div>
      )}
      <div className="pc"><h3>Activity</h3>
        {activity.length ? activity.map((e) => (
          <div key={e.seq} style={{ padding: "8px 0", borderBottom: "1px solid #EFEDE9" }}>
            <span className="mono mut">{fmt(e.time)}</span><br />{displayUser(e.actor)}: {humanize(e.message)}
          </div>
        )) : <p className="mut">No activity yet.</p>}
      </div>
      {action && <ActionModal action={action} onClose={() => setAction(null)} onDone={details.reload} />}
    </>
  );
}

// ---- Joiner and leaver journeys ----------------------------------------------------------------

const today = () => new Date().toISOString().slice(0, 10);

function KtStatus({ kt }: { kt: JourneyKt }) {
  if (kt.status === "COMPLETED") return <span className="badge ok">Completed</span>;
  if (kt.status === "CANCELLED") return <span className="badge gray">Cancelled</span>;
  return kt.dueDate < today() ? <span className="badge high">Overdue</span> : <span className="badge warn">Scheduled</span>;
}

/** Mark a KT complete with evidence (a recording, notes, a sign-off), or open it again. */
function KtModal({ request, kt, onClose, onDone }: { request: string; kt: JourneyKt; onClose: () => void; onDone: () => void }) {
  const { user, reloadData, toast } = usePortal();
  const reopen = kt.status === "COMPLETED";
  const [evidence, setEvidence] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!reopen && !evidence.trim()) {
      setError("Add evidence, for example a link to the recording or the notes.");
      return;
    }
    setBusy(true);
    try {
      await bffApi.completeKt(user, request, kt.name, !reopen, evidence.trim());
      await reloadData();
      onDone();
      onClose();
      toast(reopen ? `${kt.name} opened again` : `${kt.name} marked complete`);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal onClose={onClose}>
      <h2>{reopen ? "Open KT again" : "Mark KT complete"}</h2>
      <p className="sub" style={{ marginTop: 4 }}>{kt.name} · {displayUser(kt.trainer)} with {displayUser(kt.attendee)}</p>
      {!reopen && <>
        <label className="f" htmlFor="kt-evidence">Evidence <i>*</i></label>
        <textarea className="fld" id="kt-evidence" value={evidence} onChange={(e) => setEvidence(e.target.value)}
          placeholder="Link to the recording, slides or notes, or who signed it off" />
        <div className="hint">Group memberships waiting for this KT are granted automatically once their KTs are complete.</div>
      </>}
      <FieldError text={error} />
      <div className="mact">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn" disabled={busy} onClick={() => void save()}>{reopen ? "Open again" : "Mark complete"}</button>
      </div>
    </Modal>
  );
}

/** Everything a journey did: the steps, the requests it raised or closed, and its KTs. */
function JourneyPanel({ request: r, journey, onOpen, onChanged }: {
  request: PortalRequest; journey: JourneyView; onOpen: (id: string) => void; onChanged: () => void;
}) {
  const [kt, setKt] = useState<JourneyKt | null>(null);
  const joiner = r.capability === "Joiner journey";
  const approved = r.status === "ACTIVE" || r.status === "PROVISIONING" || r.status === "REVOKED";
  const liveKts = journey.kts.filter((k) => k.status !== "CANCELLED");
  const ktsDone = liveKts.filter((k) => k.status === "COMPLETED").length;
  const accessDone = journey.raised.filter((x) => x.status === "ACTIVE").length;
  const waiting = journey.raised.filter((x) => x.status === "PENDING_KT").length;
  const ended = r.status === "REVOKED" || (r.status === "ACTIVE" && !!r.expiresAt && Date.parse(r.expiresAt) <= Date.now());
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

  const steps = joiner ? [
    { label: "Details submitted", sub: fmt(r.createdAt), done: true },
    { label: "Manager approval", sub: approved ? fmt(r.decidedAt) : r.status === "PENDING_APPROVAL" ? "Waiting" : r.status.toLowerCase(), done: approved },
    { label: "Access raised", sub: approved ? `${accessDone} of ${journey.raised.length} ready` : "After approval", done: approved && accessDone === journey.raised.length && journey.raised.length > 0 },
    { label: "KTs", sub: approved ? `${ktsDone} of ${liveKts.length} done` : "After approval", done: approved && liveKts.length > 0 && ktsDone === liveKts.length },
  ] : [
    { label: "Resignation submitted", sub: fmt(r.createdAt), done: true },
    { label: "Manager approval", sub: approved ? fmt(r.decidedAt) : r.status === "PENDING_APPROVAL" ? "Waiting" : r.status.toLowerCase(), done: approved },
    { label: "Handover KTs", sub: approved ? `${ktsDone} of ${liveKts.length} done` : "After approval", done: approved && (liveKts.length === 0 || ktsDone === liveKts.length) },
    { label: "Access removed", sub: ended ? (r.status === "REVOKED" ? "Revoked" : "End of last working day")
      : r.lastWorkingDay ? `End of ${dayLabel(r.lastWorkingDay)}` : "", done: ended },
  ];
  const firstOpen = steps.findIndex((s) => !s.done);

  return (
    <div className="pc">
      <h3>{joiner ? "Joiner journey: what happened" : "Leaver journey: what happened"}</h3>
      <ol className="jsteps" style={{ padding: 0 }}>
        {steps.map((s, i) => <li key={s.label} className={s.done ? "done" : i === firstOpen ? "now" : ""}><b>{s.label}</b>{s.sub}</li>)}
      </ol>

      {joiner && (
        <>
          <span className="lab" style={{ marginTop: 18 }}>Requests raised for {displayUser(r.requester)}</span>
          {journey.raised.length ? (
            <>
              <div className="progress" aria-label={`${accessDone} of ${journey.raised.length} ready`}><i style={{ width: `${pct(accessDone, journey.raised.length)}%` }} /></div>
              <div className="tw"><table>
                <thead><tr><th>Request</th><th>Item</th><th>Catalogue</th><th>Status</th></tr></thead>
                <tbody>{journey.raised.map((x) => (
                  <tr key={x.id}>
                    <td><button className="lnk" onClick={() => onOpen(x.id)}>{x.id}</button></td>
                    <td><b>{x.capability}</b>: {x.option}{x.directoryGroupName ? ` (${x.directoryGroupName})` : ""}</td>
                    <td>{x.catalogueName ?? x.catalogueId}</td>
                    <td><StatusBadge status={x.status} /></td>
                  </tr>
                ))}</tbody>
              </table></div>
              {waiting > 0 && <p className="hint">Items pending KT completion are granted automatically once the KTs below are marked complete.</p>}
            </>
          ) : <p className="mut">{approved ? "Nothing was raised. The activity log says why." : "Raised automatically once the journey is approved."}</p>}
        </>
      )}

      {!joiner && (
        <>
          <span className="lab" style={{ marginTop: 18 }}>Requests closed by this journey</span>
          {journey.closed.length ? (
            <div className="tw"><table>
              <thead><tr><th>Request</th><th>Item</th><th>Outcome</th></tr></thead>
              <tbody>{journey.closed.map((x) => (
                <tr key={x.id}>
                  <td><button className="lnk" onClick={() => onOpen(x.id)}>{x.id}</button></td>
                  <td><b>{x.capability}</b>: {x.option}{x.directoryGroupName ? ` (${x.directoryGroupName})` : ""}</td>
                  <td><StatusBadge status={x.status} /> <span className="mut">{x.status === "REVOKED" ? "access removed" : x.status === "CANCELLED" ? "was waiting for approval" : ""}</span></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <p className="mut">{ended ? "There was no access to remove." : "Access is removed and waiting requests are cancelled at the end of the last working day."}</p>}
        </>
      )}

      <span className="lab" style={{ marginTop: 18 }}>{joiner ? "Knowledge transfers scheduled" : `Handover KTs to ${displayUser(r.backupOwner)}`}</span>
      {journey.kts.length ? (
        <>
          <div className="progress" aria-label={`${ktsDone} of ${liveKts.length} KTs done`}><i style={{ width: `${pct(ktsDone, liveKts.length)}%` }} /></div>
          <div className="tw"><table>
            <thead><tr><th>KT</th><th>Trainer</th><th>Attendee</th><th>Due</th><th>Status</th><th>Evidence</th><th></th></tr></thead>
            <tbody>{journey.kts.map((k) => (
              <tr key={k.name}>
                <td>{k.name}</td>
                <td>{displayUser(k.trainer)}</td>
                <td>{displayUser(k.attendee)}</td>
                <td style={{ whiteSpace: "nowrap" }}>{dayLabel(k.dueDate)}</td>
                <td><KtStatus kt={k} /></td>
                <td>{k.evidence ? <>{k.evidence}<br /><span className="mut">{displayUser(k.updatedBy)} · {fmt(k.updatedAt)}</span></> : <span className="mut">None</span>}</td>
                <td style={{ whiteSpace: "nowrap" }}>{k.canComplete && k.status !== "CANCELLED" && (
                  <button className="btn ghost sm" onClick={() => setKt(k)}>{k.status === "COMPLETED" ? "Open again" : "Mark complete"}</button>
                )}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </>
      ) : <p className="mut">{approved ? "No KTs in this plan." : "Booked automatically once the journey is approved."}</p>}
      {kt && <KtModal request={r.id} kt={kt} onClose={() => setKt(null)} onDone={onChanged} />}
    </div>
  );
}

const JOURNEY_TABS = ["Joiners", "Leavers", "Joiner register"] as const;

/** HR and managers: every joiner and leaver journey they can see, and where each person stands. */
export function JourneysPage() {
  const { user, me, data, route, go } = usePortal();
  const [tab, setTab] = useState<(typeof JOURNEY_TABS)[number]>("Joiners");
  const list = useLoad(() => requestApi.list(user, "lifecycle"), [data]);

  if (route.requestId) return <RequestDetailPage id={route.requestId} from="journeys" />;
  const all = list.data ?? [];
  const joiners = all.filter((r) => r.capability === "Joiner journey");
  const leavers = all.filter((r) => r.capability === "Leaver journey");
  const rows = tab === "Joiners" ? joiners : leavers;
  const canRegister = !!me.hr || me.role === "admin";
  const statusOf = (id: string) => people.find((p) => p.id === id)?.status;
  const count = (s: string) => new Set(all.map((r) => r.requester).filter((id) => statusOf(id) === s)).size;
  const waiting = all.filter((r) => r.status === "PENDING_APPROVAL").length;

  return (
    <>
      <div className="ph"><div><h1>People journeys</h1><p className="lead">
        {me.hr || me.role === "admin" ? "Every joiner and leaver journey in the firm." : "Joiner and leaver journeys for your team."} Open one to see the requests it raised or closed and its KTs.
      </p></div></div>
      <div className="tiles">
        <div className="tile r"><b>{count("joining")}</b><span>Joining</span></div>
        <div className="tile"><b>{count("leaving")}</b><span>Leaving</span></div>
        <div className="tile"><b>{count("left")}</b><span>Left, access removed</span></div>
        <div className="tile"><b>{waiting}</b><span>Journeys waiting for approval</span></div>
      </div>
      <div className="tabs">{JOURNEY_TABS.filter((t) => t !== "Joiner register" || canRegister).map((t) => (
        <button key={t} className={`tab ${tab === t ? "on" : ""}`} onClick={() => setTab(t)}>
          {t}{t === "Joiner register" ? "" : ` (${(t === "Joiners" ? joiners : leavers).length})`}
        </button>
      ))}</div>
      {tab === "Joiner register" ? <JoinerRegister />
        : list.error ? <ErrorNote message={list.error} onRetry={list.reload} />
        : !list.data ? <Loading />
        : rows.length ? (
          <div className="tw"><table>
            <thead><tr><th>Person</th><th>Team</th><th>{tab === "Joiners" ? "Start date" : "Last working day"}</th><th>Journey</th><th>Person status</th><th></th></tr></thead>
            <tbody>{rows.map((r) => {
              const status = statusOf(r.requester);
              return (
                <tr key={r.id}>
                  <td><b>{displayUser(r.requester)}</b><br /><span className="mut">{r.joiner?.jobTitle ?? titleOf(r.requester)}</span></td>
                  <td>{people.find((p) => p.id === r.requester)?.teams?.join(", ") || "—"}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{dayLabel(tab === "Joiners" ? r.joiner?.startDate : r.lastWorkingDay) || "—"}</td>
                  <td>{r.id} <StatusBadge status={r.status} /></td>
                  <td>{status && status !== "active" ? <span className={`flag ${status === "left" ? "left" : ""}`}>{status}</span> : <span className="mut">active</span>}</td>
                  <td><button className="lnk" onClick={() => go({ page: "journeys", requestId: r.id })}>View journey</button></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        ) : <Empty title={`No ${tab.toLowerCase()} yet`}>Journeys appear here when someone raises one from the People Lifecycle catalogue.</Empty>}
    </>
  );
}

// ---- Delegating approver --------------------------------------------------------------------

export function DelegationPage() {
  const { user, me, data, reloadData, reloadMe, toast } = usePortal();
  const admin = me.role === "admin";
  const config = useLoad(() => (admin ? bffApi.opa(user) : Promise.resolve(null)), [admin, me.away]);
  const involved = useLoad(() => requestApi.list(user, "involved"), [data]);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const approvers: { id: string; role: string; away: boolean }[] = admin && config.data
    ? [...new Set(Object.values(config.data.teams).flatMap((t) => [...t.l1, ...t.l2]))].map((id) => ({
      id,
      role: Object.values(config.data!.teams).some((t) => t.l2.includes(id)) ? "l2" : "l1",
      away: config.data!.platform.inactive.includes(id),
    }))
    : me.role === "l1" || me.role === "l2" ? [{ id: me.id, role: me.role, away: me.away }] : [];

  async function toggle(id: string, away: boolean) {
    setBusy(true);
    try {
      const res = await bffApi.setAvailability(user, id, !away);
      await Promise.all([reloadMe(), reloadData()]);
      config.reload();
      toast(`${displayUser(id)} is ${res.away ? "away" : "available"}${res.rerouted ? `. ${res.rerouted} pending step${res.rerouted > 1 ? "s" : ""} re-routed` : ""}`);
    } catch (e) {
      toast(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function delegate(r: PortalRequest) {
    const cur = r.steps.find((s) => s.current);
    const to = targets[r.id] ?? delegationCandidates.find((p) => p.id !== r.requester && !cur?.assignees.includes(p.id))?.id;
    if (!to) return;
    try {
      await requestApi.delegate(user, r.id, to);
      await reloadData();
      toast(`${r.id} delegated to ${displayUser(to)}`);
    } catch (e) {
      toast(getErrorMessage(e));
    }
  }

  const history = (involved.data ?? []).flatMap((r) => r.steps.filter((s) => s.delegatedFrom).map((s) => ({ r, s })));

  return (
    <>
      <div className="ph"><div><h1>Delegating approver</h1><p className="lead">Only approvers can delegate, and only to an employee other than the requester. If an approver is away, requests move one level up on their own.</p></div></div>
      <div className="pc"><h3>Approver availability</h3>
        {admin && config.error && <ErrorNote message={config.error} onRetry={config.reload} />}
        {admin && !config.data && !config.error && <Loading />}
        {approvers.length === 0 && (!admin || config.data) && <p className="mut">You are not listed as an approver in OPA.</p>}
        {approvers.map((a) => (
          <div key={a.id} className="acts" style={{ justifyContent: "space-between", margin: 0, padding: "10px 0", borderBottom: "1px solid #EFEDE9" }}>
            <span><b>{displayUser(a.id)}</b> <span className="mut">{ROLE_SHORT[a.role]}</span></span>
            <button className={`sw ${a.away ? "" : "on"}`} role="switch" aria-checked={!a.away} disabled={busy} onClick={() => void toggle(a.id, a.away)}>
              <i />{a.away ? "Away" : "Available"}
            </button>
          </div>
        ))}
        <p className="hint">Marking someone away sends their pending requests to the next level: L1 to L2, then to a super admin.</p>
      </div>
      <h2 style={{ margin: "6px 0 12px" }}>Requests you can delegate</h2>
      {data.approvals.length ? (
        <div className="tw"><table>
          <thead><tr><th>Request</th><th>Requester</th><th>Step</th><th>Delegate to</th><th></th></tr></thead>
          <tbody>
            {data.approvals.map((r) => {
              const cur = r.steps.find((s) => s.current);
              const options = delegationCandidates.filter((p) => p.id !== r.requester && !cur?.assignees.includes(p.id));
              return (
                <tr key={r.id}>
                  <td>{r.id}<br /><span className="mut">{r.capability}: {r.option}</span></td>
                  <td>{displayUser(r.requester)}</td>
                  <td>{cur?.level} · {displayUsers(cur?.assignees ?? [])}</td>
                  <td><select className="fld" aria-label={`Delegate ${r.id} to`} value={targets[r.id] ?? options[0]?.id ?? ""}
                    onChange={(e) => setTargets({ ...targets, [r.id]: e.target.value })}>
                    {options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select></td>
                  <td><button className="btn sm" onClick={() => void delegate(r)}>Delegate</button></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      ) : <Empty title="No pending requests to delegate" />}
      <h2 style={{ margin: "28px 0 12px" }}>Delegation history</h2>
      {history.length ? (
        <div className="tw"><table>
          <thead><tr><th>Request</th><th>From</th><th>To</th></tr></thead>
          <tbody>{history.map(({ r, s }, i) => <tr key={i}><td>{r.id}</td><td>{displayUser(s.delegatedFrom)}</td><td>{displayUsers(s.assignees)}</td></tr>)}</tbody>
        </table></div>
      ) : <p className="mut">No delegations yet.</p>}
    </>
  );
}

// ---- Analytics -------------------------------------------------------------------------------

function Bars({ items, red }: { items: [string, number][]; red?: boolean }) {
  const max = Math.max(1, ...items.map((i) => i[1]));
  return <>{items.map(([label, n]) => (
    <div className={`bar ${red ? "r" : ""}`} key={label}><span>{label}</span><div className="t"><i style={{ width: `${(n / max) * 100}%` }} /></div><b>{n}</b></div>
  ))}</>;
}

export function AnalyticsPage() {
  const { user, me, data } = usePortal();
  const list = useLoad(() => requestApi.list(user, "involved"), [data]);
  if (list.error) return <ErrorNote message={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  const rs = list.data;
  const n = rs.length;
  const count = (s: string) => rs.filter((r) => r.status === s).length;
  const active = count("ACTIVE") + count("PROVISIONING"), pending = count("PENDING_APPROVAL"), rejected = count("REJECTED");
  const hours = rs.flatMap((r) => r.steps.filter((s) => s.decidedAt).map((s) => (new Date(s.decidedAt!).getTime() - new Date(r.createdAt).getTime()) / 36e5));
  const avg = hours.length ? (hours.reduce((a, b) => a + b, 0) / hours.length).toFixed(1) + " h" : "n/a";
  const moved = rs.filter((r) => r.steps.some((s) => s.note)).length;
  const byCat = new Map<string, number>();
  rs.forEach((r) => byCat.set(r.catalogueName ?? r.catalogueId, (byCat.get(r.catalogueName ?? r.catalogueId) ?? 0) + 1));
  const byRisk: [string, number][] = ["Low", "Medium", "High"].map((k) => [`${k} risk`, rs.filter((r) => (r.risk ?? "Medium") === k).length]);
  const w = (x: number) => (n ? (x / n) * 100 : 0);

  return (
    <>
      <div className="ph"><div><h1>Analytics</h1><p className="lead">{me.role === "admin" ? "Across the whole portal." : "Across requests you raised or handle."}</p></div></div>
      <div className="tiles">
        <div className="tile r"><b>{n}</b><span>Requests</span></div>
        <div className="tile"><b>{pending}</b><span>Waiting for approval</span></div>
        <div className="tile"><b>{active}</b><span>Approved and provisioned automatically</span></div>
        <div className="tile"><b>{rejected}</b><span>Rejected</span></div>
        <div className="tile"><b>{moved}</b><span>Escalated or delegated</span></div>
        <div className="tile"><b>{avg}</b><span>Average time to a decision</span></div>
        <div className="tile"><b>0</b><span>Manual provisioning steps</span></div>
      </div>
      <div className="two">
        <div className="pc"><h3>Requests by catalogue</h3>{byCat.size ? <Bars items={[...byCat.entries()].sort((a, b) => b[1] - a[1])} red /> : <p className="mut">No data</p>}</div>
        <div className="pc"><h3>Requests by risk</h3><Bars items={byRisk} /></div>
      </div>
      <div className="pc"><h3>Status mix</h3>
        <div className="seg" role="img" aria-label="Status mix">
          <i style={{ width: `${w(active)}%`, background: "var(--ok)" }} />
          <i style={{ width: `${w(pending)}%`, background: "#C98A00" }} />
          <i style={{ width: `${w(rejected)}%`, background: "var(--red)" }} />
        </div>
        <div className="key">
          <span style={{ ["--c" as string]: "var(--ok)" }}>Provisioned {active}</span>
          <span style={{ ["--c" as string]: "#C98A00" }}>Pending {pending}</span>
          <span style={{ ["--c" as string]: "var(--red)" }}>Rejected {rejected}</span>
        </div>
      </div>
    </>
  );
}
