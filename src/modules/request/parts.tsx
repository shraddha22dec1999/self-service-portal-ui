import { durTxt, fmt } from "../../core/format";
import { displayUser, displayUsers, humanize } from "../../core/identity";
import { personDateTxt } from "./lifecycle";
import type { PortalRequest, RequestStatus } from "./types";

export const STATUS_LABEL: Record<RequestStatus, string> = {
  PENDING_APPROVAL: "Pending approval",
  SCHEDULED: "Scheduled",
  PROVISIONING: "Provisioning...",
  ACTIVE: "Active",
  COMPLETED: "Completed",
  REVOKED: "Revoked",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  FAILED: "Failed",
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  const cls = status === "ACTIVE" || status === "COMPLETED" ? "ok" : status === "REJECTED" || status === "FAILED" ? "high"
    : status === "CANCELLED" || status === "REVOKED" ? "gray" : status === "PROVISIONING" || status === "SCHEDULED" ? "ink" : "warn";
  return <span className={`badge ${cls}`}>{STATUS_LABEL[status]}</span>;
}

export const durationOf = (r: PortalRequest) => ({ permanent: r.permanent, months: r.months, days: r.days });

export const decisionLabel = (d: "APPROVED" | "REJECTED") => (d === "APPROVED" ? "Approved" : "Rejected");

/** L1 -> L2 chain with each step's state, then step notes and the OPA change, as on the request cards. */
export function Chain({ request }: { request: PortalRequest }) {
  const pending = request.status === "PENDING_APPROVAL";
  return (
    <>
      <div className="chain">
        {request.steps.map((s, i) => (
          <span key={`${s.level}-${i}`} style={{ display: "contents" }}>
            {i > 0 && <span className="mut">&rarr;</span>}
            <span className={`step ${s.decision === "APPROVED" ? "ok" : s.decision === "REJECTED" ? "no" : s.current && pending ? "now" : ""}`}>
              <b>{s.level}</b> {displayUsers(s.assignees)}
              {s.decision ? ` · ${decisionLabel(s.decision)}` : s.current && pending ? " · waiting" : ""}
            </span>
          </span>
        ))}
      </div>
      {request.steps.filter((s) => s.note).map((s, i) => (
        <div className="note" key={i}>{s.level}: {humanize(s.note)}</div>
      ))}
      {request.opaPath && (
        <div className="note"><b>OPA change:</b> {request.opaPath}{request.status === "ACTIVE" ? ". Applied." : ""}</div>
      )}
    </>
  );
}

export function Meta({ request }: { request: PortalRequest }) {
  return (
    <div className="meta">
      <span>Catalogue <b>{request.catalogueName ?? request.catalogueId}</b></span>
      <span>Requested by <b>{displayUser(request.requester)}</b></span>
      {request.targetUser && request.targetUser !== request.requester && <span>For <b>{displayUser(request.targetUser)}</b></span>}
      <span>Backup owner <b>{displayUser(request.backupOwner)}</b></span>
      {request.person ? <>
        <span>{request.person.action === "JOIN" ? "Joiner" : "Leaver"} <b>{request.person.name}</b></span>
        <span><b>{personDateTxt(request.person)}</b></span>
      </> : <span>Duration <b>{durTxt(durationOf(request))}</b></span>}
      <span>{fmt(request.createdAt)}</span>
    </div>
  );
}
