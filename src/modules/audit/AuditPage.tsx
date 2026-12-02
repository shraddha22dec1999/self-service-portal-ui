import { useState } from "react";
import { bffApi } from "../../bff/api";
import { fmt } from "../../core/format";
import { displayUser, humanize } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { ErrorNote, Icon, Loading, useLoad } from "../../core/ui";

/** The hash-chained audit log, scoped by the BFF: everything for super admins, otherwise your own. */
export function AuditPage() {
  const { user, data, toast } = usePortal();
  const view = useLoad(() => bffApi.audit(user), [data]);
  const [filter, setFilter] = useState("");
  const [csv, setCsv] = useState(false);

  if (view.error) return <ErrorNote message={view.error} onRetry={view.reload} />;
  if (!view.data) return <Loading message="Loading audit records…" />;
  const all = view.data.scope === "all";
  const q = filter.toLowerCase();
  const rows = [...view.data.entries].reverse().filter((e) =>
    !q || `${displayUser(e.actor)} ${e.actor} ${e.action} ${humanize(e.message)} ${e.requestId ?? ""}`.toLowerCase().includes(q));
  const csvText = "time,actor,event,request,hash\n" + view.data.entries.map((e) =>
    [e.time, e.actor, e.message, e.requestId ?? "", e.hash].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n");

  async function verify() {
    try {
      const fresh = await bffApi.audit(user);
      const v = fresh.verification;
      toast(v.intact ? `Chain verified: ${fresh.entries.length} entries intact` : `Chain broken at entry ${v.firstBrokenSeq ?? "?"}: an entry was changed`);
      view.reload();
    } catch (e) {
      toast(e instanceof Error ? e.message : "Could not verify the chain");
    }
  }

  return (
    <>
      <div className="ph">
        <div><h1>Activity & Audit</h1><p className="lead">{all
          ? "Every action in the portal. Entries are append-only and chained by hash, so any change is detectable."
          : "Activity on requests you raised or handle. Super admins see the full log."}</p></div>
        <div className="acts" style={{ margin: 0 }}>
          <button className="btn sm" onClick={() => void verify()}>Verify chain</button>
          <button className="btn ghost sm" onClick={() => setCsv(!csv)}>{csv ? "Hide CSV" : "Show CSV"}</button>
        </div>
      </div>
      <div className="search" style={{ margin: "0 0 16px", maxWidth: 420 }}>
        <Icon name="search" size={18} />
        <input placeholder="Filter by person, request or event" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter audit log" />
      </div>
      {csv && <textarea className="fld mono" readOnly rows={6} style={{ marginBottom: 14 }} value={csvText} />}
      <div className="tw"><table>
        <thead><tr><th>Time</th><th>Actor</th><th>Event</th><th>Hash</th></tr></thead>
        <tbody>
          {rows.length ? rows.map((e) => (
            <tr key={e.seq}>
              <td className="mono" style={{ whiteSpace: "nowrap" }}>{fmt(e.time)}</td>
              <td>{displayUser(e.actor)}</td>
              <td>{humanize(e.message)}{e.requestId ? <span className="mut"> · {e.requestId}</span> : null}</td>
              <td className="mono hashcell" title={e.hash}>{e.hash.slice(0, 12)}</td>
            </tr>
          )) : <tr><td colSpan={4} className="mut">No entries</td></tr>}
        </tbody>
      </table></div>
    </>
  );
}
