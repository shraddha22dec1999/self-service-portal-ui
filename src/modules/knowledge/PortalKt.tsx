import { useState } from "react";
import { fmt, getErrorMessage } from "../../core/format";
import { usePortal } from "../../core/portal";
import { ErrorNote, Loading, Modal, useLoad } from "../../core/ui";
import { portalKtApi } from "./api";

const GROUP_EXAMPLES = [
  ["Product-Confluence-Readers", "Read access to all Product Confluence spaces. Everyone in Product has it."],
  ["Product-Repository-Writers", "Its admin approves write access to Product repositories."],
  ["Product-Confluence-docs-1x2y3z-Writers", "Write access to one space, called Docs. Created when the first request is raised."],
  ["Cloud-Account-Test-Readers", "Reader role in the Test cloud account. No ID, because the list of accounts is fixed."],
];

/** The KT document about this portal, with the reader's confirmation. */
export function PortalKtCard() {
  const { user } = usePortal();
  const [open, setOpen] = useState(false);
  const status = useLoad(() => portalKtApi.status(user), [user]);
  return (
    <section className="pc">
      <div className="r1">
        <h3>KT: Introduction to the Self Service Portal</h3>
        {status.data && <span className={`badge ${status.data.completed ? "ok" : "gray"}`}>
          {status.data.completed ? "Read and confirmed" : "Optional"}</span>}
      </div>
      <p style={{ color: "var(--ink2)", marginBottom: 14 }}>What this portal does, how requests are approved, and how ADO groups are named. Reading it is recommended, not required.</p>
      <button className="btn sm" onClick={() => setOpen(true)}>{status.data?.completed ? "Open KT document" : "Read KT document"}</button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h2>Introduction to the Self Service Portal</h2>
          <h3 style={{ margin: "18px 0 6px" }}>What this is</h3>
          <p>This is the Self Service Portal repository. The portal is one place to ask for the access and services you need at work,
            such as a code repository, a Jira project or a Confluence space, without emailing around for approval.</p>

          <h3 style={{ margin: "18px 0 6px" }}>What it does</h3>
          <ul style={{ paddingLeft: 20, margin: 0 }}>
            <li>Shows the services your team can request, and recommends the usual ones.</li>
            <li>Gives everyone who joins Product read access to its repositories, Jira and Confluence.</li>
            <li>Sends each request to the right approver: the group admin for repository, Jira and Confluence access, or your L1 and L2 managers for the rest.</li>
            <li>Adds approved access, removes it when it expires or the person leaves, and keeps an audit trail.</li>
          </ul>
          <div className="note">Access changes are currently made in the portal's own directory simulator. It is not connected to the real ADO, Jira, Confluence or GitHub yet.</div>

          <h3 style={{ margin: "18px 0 6px" }}>How to request access</h3>
          <ol style={{ paddingLeft: 20, margin: 0 }}>
            <li>Open Service Catalog, choose a card and pick what you want to do.</li>
            <li>Say who it is for, what it is for and how long it is needed.</li>
            <li>Follow progress under My requests. You cannot approve your own request.</li>
          </ol>

          <h3 style={{ margin: "18px 0 6px" }}>ADO group naming convention</h3>
          <p>Group names read from left to right: whose it is, which tool, and what it allows.</p>
          <p className="mono" style={{ margin: "8px 0" }}>Team-Tool-Role<br />Team-Tool-Resource-ID-Role</p>
          <dl className="kv">
            <dt>Team</dt><dd>Who the group belongs to: Product or Cloud</dd>
            <dt>Tool</dt><dd>Repository, Jira, Confluence or Account</dd>
            <dt>Resource</dt><dd>One repository, project or space, in lower case with dashes. Left out when the group covers all of them.</dd>
            <dt>ID</dt><dd>A short code the portal adds so that similar names never clash</dd>
            <dt>Role</dt><dd>Readers or Writers; repositories also have Reviewers and Admins. Cloud accounts have Readers, Contributors and Owners</dd>
          </dl>
          <div className="tw" style={{ marginTop: 14 }}><table>
            <thead><tr><th>Example</th><th>What it means</th></tr></thead>
            <tbody>{GROUP_EXAMPLES.map(([name, meaning]) => (
              <tr key={name}><td style={{ overflowWrap: "anywhere" }}><b>{name}</b></td><td>{meaning}</td></tr>
            ))}</tbody>
          </table></div>

          {status.error ? <div style={{ marginTop: 16 }}><ErrorNote message={status.error} onRetry={status.reload} /></div>
            : !status.data ? <Loading />
            : status.data.completed
              ? <div className="note" role="status">You confirmed that you read this document on {fmt(status.data.updatedAt)}.</div>
              : <Consent onConfirmed={() => { setOpen(false); status.reload(); }} />}
        </Modal>
      )}
    </section>
  );
}

function Consent({ onConfirmed }: { onConfirmed: () => void }) {
  const { user, toast } = usePortal();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function confirm() {
    setBusy(true);
    setFailure("");
    try {
      await portalKtApi.confirm(user);
      toast("Thank you. Your confirmation has been recorded");
      onConfirmed();
    } catch (e) {
      setFailure(getErrorMessage(e));
      setBusy(false);
    }
  }

  return (
    <>
      {failure && <div style={{ marginTop: 16 }}><ErrorNote message={failure} /></div>}
      <label style={{ display: "flex", gap: 10, alignItems: "flex-start", marginTop: 20 }}>
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} style={{ marginTop: 4 }} />
        <span>I confirm that I have read and understood this KT document.</span>
      </label>
      <p className="hint">Your name and the date are recorded in the audit log.</p>
      <div className="mact"><button className="btn" disabled={!agreed || busy} onClick={() => void confirm()}>Confirm</button></div>
    </>
  );
}
