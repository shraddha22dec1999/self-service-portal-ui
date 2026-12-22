import { dayLabel, fmt, plural } from "../../core/format";
import { displayUser } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { Empty, Icon } from "../../core/ui";
import { StatusBadge, durationOf } from "../request/parts";

const DAY = 24 * 60 * 60 * 1000;

/** Role-aware landing page built from the same request and notification data as the portal screens. */
export function HomePage() {
  const { me, data, go, canNav } = usePortal();
  const ownRequests = data.mine.filter((request) => request.requester === me.id);
  const now = Date.parse(data.generatedAt);
  const joiner = ownRequests.find((r) => r.capability === "Joiner journey" && r.status !== "REJECTED" && r.status !== "CANCELLED");
  const leaver = ownRequests.find((r) => r.capability === "Leaver journey" && r.status !== "REJECTED" && r.status !== "CANCELLED");
  const activeAccess = ownRequests.filter((request) => request.status === "ACTIVE"
    && (!request.expiresAt || Date.parse(request.expiresAt) > now));
  const expiring = activeAccess
    .filter((request) => request.expiresAt && Date.parse(request.expiresAt) >= now
      && Date.parse(request.expiresAt) <= now + 30 * DAY)
    .sort((a, b) => Date.parse(a.expiresAt ?? "") - Date.parse(b.expiresAt ?? ""));
  const openRequests = data.mine.filter((request) => request.status === "PENDING_APPROVAL" || request.status === "PROVISIONING"
    || request.status === "PENDING_KT");
  const failedRequests = ownRequests.filter((request) => request.status === "FAILED");
  const unread = data.notifications.filter((notification) => !notification.read).length;
  const approvals = [...data.approvals].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)).slice(0, 5);
  const approvalAccess = canNav("approvals");
  const queue = approvalAccess ? approvals : [...openRequests]
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)).slice(0, 5);
  const recent = [...data.mine].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 5);

  return (
    <>
      <section className="hero">
        <div className="eyebrow">YOUR WORKSPACE, CONNECTED</div>
        <div className="hero-heading"><h1>Welcome, {displayUser(me.id)}</h1></div>
        <p className="workspace-subtitle">A single place to manage access, follow requests, and find the knowledge and services you need.</p>
        <div className="acts" style={{ marginTop: 18 }}>
          <button className="btn" onClick={() => go({ page: "catalog" })}><Icon name="plus" size={16} />Browse services</button>
          <button className="btn ghost" onClick={() => go({ page: "knowledge" })}><Icon name="book" size={16} />Knowledge & learning</button>
        </div>
      </section>

      {me.employment === "joining" && (
        <div className="note" role="status" style={{ marginBottom: 18 }}>
          <b>Welcome aboard.</b> {joiner
            ? <>Your joiner journey {joiner.id} is {joiner.status === "PENDING_APPROVAL" ? "waiting for your manager" : "approved"}.{" "}
              <button className="lnk" onClick={() => go({ page: "requests", requestId: joiner.id })}>See your access and KTs</button></>
            : <>Start your joiner journey from the People Lifecycle catalogue: your access and inductions are set up from it.{" "}
              <button className="lnk" onClick={() => go({ page: "catalog", catalogueId: "people_lifecycle_catalogue" })}>Start now</button></>}
        </div>
      )}
      {me.employment === "leaving" && (
        <div className="note" role="status" style={{ marginBottom: 18 }}>
          <b>You are leaving{me.lastWorkingDay ? ` on ${dayLabel(me.lastWorkingDay)}` : ""}.</b> Your access is removed at the end of that day.{" "}
          {leaver && <button className="lnk" onClick={() => go({ page: "requests", requestId: leaver.id })}>See your handover KTs</button>}
        </div>
      )}

      <section className="overview" aria-label="Your workspace summary">
        <SummaryStat label="Awaiting your approval" value={data.approvals.length} note="Requests needing a decision"
          onClick={approvalAccess ? () => go({ page: "approvals" }) : undefined} />
        <SummaryStat label="Active access" value={activeAccess.length} note="Access requests in your name"
          onClick={canNav("requests") ? () => go({ page: "requests" }) : undefined} />
        <SummaryStat label="Expiring in 30 days" value={expiring.length} note="Based on provisioning expiry dates"
          onClick={canNav("requests") ? () => go({ page: "requests" }) : undefined} />
        <SummaryStat label="Unread notifications" value={unread} note="Updates and request outcomes"
          onClick={canNav("notifications") ? () => go({ page: "notifications" }) : undefined} />
      </section>

      <div className="pg">
        <section className="pc">
          <div className="section-heading">
            <div><h3>{approvalAccess ? "Needs your attention" : "Request progress"}</h3>
              <p>{approvalAccess ? "Approvals are ordered from oldest to newest." : "Your open requests, oldest first."}</p></div>
            <button className="lnk" onClick={() => go({ page: approvalAccess ? "approvals" : "requests" })}>
              {approvalAccess ? "Open queue" : "My requests"} <Icon name="chev" size={14} />
            </button>
          </div>
          {queue.length ? (
            <div className="tw"><table>
              <thead><tr><th>Request</th>{approvalAccess ? <th>Requester</th> : <th>Status</th>}<th>{approvalAccess ? "Waiting since" : "Submitted"}</th><th /></tr></thead>
              <tbody>{queue.map((request) => (
                <tr key={request.id}>
                  <td><b>{request.capability}: {request.option}</b><br /><span className="mut">{request.id} · {request.catalogueName ?? request.catalogueId}</span></td>
                  <td>{approvalAccess ? displayUser(request.requester) : <StatusBadge status={request.status} />}</td>
                  <td>{fmt(request.createdAt)}</td>
                  <td><button className="lnk" onClick={() => go({ page: approvalAccess ? "approvals" : "requests", requestId: request.id })}>
                    {approvalAccess ? "Review" : "Details"}
                  </button></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty title={approvalAccess ? "No approvals waiting" : "No requests in progress"}>
            {approvalAccess ? "New requests assigned to you will appear here." : "New requests and their progress will appear here."}
          </Empty>}
        </section>

        <section className="pc">
          <div className="section-heading">
            <div><h3>My access</h3><p>Current access and upcoming expiry dates.</p></div>
            <button className="lnk" onClick={() => go({ page: "requests" })}>All requests <Icon name="chev" size={14} /></button>
          </div>
          {expiring.length ? (
            <div className="tw"><table>
              <thead><tr><th>Access</th><th>Service</th><th>Expires</th></tr></thead>
              <tbody>{expiring.map((request) => (
                <tr key={request.id}>
                  <td><b>{request.capability}: {request.option}</b><br /><span className="mut">{request.id}</span></td>
                  <td>{request.catalogueName ?? request.catalogueId}</td>
                  <td><span className="badge warn">{new Date(request.expiresAt!).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</span></td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : activeAccess.length ? (
            <div className="tw"><table>
              <thead><tr><th>Access</th><th>Service</th><th>Duration</th></tr></thead>
              <tbody>{activeAccess.slice(0, 5).map((request) => (
                <tr key={request.id}>
                  <td><b>{request.capability}: {request.option}</b><br /><span className="mut">{request.id}</span></td>
                  <td>{request.catalogueName ?? request.catalogueId}</td>
                  <td>{durationOf(request).permanent ? "Permanent" : request.expiresAt
                    ? new Date(request.expiresAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
                    : "Expiry not reported"}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty title="No active access">Approved access will appear here once provisioning completes.</Empty>}
        </section>
      </div>

      {failedRequests.length > 0 && (
        <section className="pc">
          <div className="section-heading"><div><h3>Requests needing follow-up</h3><p>{plural(failedRequests.length, "request")} failed during provisioning.</p></div></div>
          <div className="tw"><table>
            <thead><tr><th>Request</th><th>Service</th><th>Status</th><th /></tr></thead>
            <tbody>{failedRequests.slice(0, 5).map((request) => (
              <tr key={request.id}>
                <td><b>{request.capability}: {request.option}</b><br /><span className="mut">{request.id}</span></td>
                <td>{request.catalogueName ?? request.catalogueId}</td>
                <td><StatusBadge status={request.status} /></td>
                <td><button className="lnk" onClick={() => go({ page: "requests", requestId: request.id })}>View details</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        </section>
      )}

      <section className="pc">
        <div className="section-heading">
          <div><h3>Recent requests</h3><p>{openRequests.length} {openRequests.length === 1 ? "request is" : "requests are"} pending or provisioning.</p></div>
          <button className="lnk" onClick={() => go({ page: "requests" })}>View all <Icon name="chev" size={14} /></button>
        </div>
        {recent.length ? (
          <div className="tw"><table>
            <thead><tr><th>Request</th><th>Service</th><th>Status</th><th>Submitted</th><th /></tr></thead>
            <tbody>{recent.map((request) => (
              <tr key={request.id}>
                <td><b>{request.capability}: {request.option}</b><br /><span className="mut">{request.id}</span></td>
                <td>{request.catalogueName ?? request.catalogueId}</td>
                <td><StatusBadge status={request.status} /></td>
                <td>{fmt(request.createdAt)}</td>
                <td><button className="lnk" onClick={() => go({ page: "requests", requestId: request.id })}>Details</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty title="No requests yet">Browse services to start your first request.</Empty>}
      </section>
    </>
  );
}

function SummaryStat({ label, value, note, onClick }: { label: string; value: number; note: string; onClick?: () => void }) {
  const content = <><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-note">{note}</span></>;
  return onClick
    ? <button className="stat" onClick={onClick} style={{ textAlign: "left", background: "transparent" }}>{content}</button>
    : <div className="stat">{content}</div>;
}
