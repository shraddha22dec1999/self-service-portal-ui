import { useState } from "react";
import { getErrorMessage } from "../../core/format";
import { displayUser, titleOf } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { Empty, ErrorNote, Loading, Modal, useLoad } from "../../core/ui";
import { directoryApi, type DirectoryGroup } from "./api";

const lines = (text: string) => [...new Set(text.split(/\r?\n/).map((value) => value.trim()).filter(Boolean))];

/** Who is in a group right now, opened from the inventory table. */
function MembersModal({ group, onClose }: { group: DirectoryGroup; onClose: () => void }) {
  const { user } = usePortal();
  const members = useLoad(() => directoryApi.members(user, group.name), [user, group.name]);
  return (
    <Modal onClose={onClose}>
      <h2>{group.name}</h2>
      <p className="sub" style={{ marginTop: 4 }}>{group.description}</p>
      <p className="sub" style={{ margin: "4px 0 16px" }}>Group admin: <b>{displayUser(group.owner) || "Not set"}</b></p>
      {members.error ? <ErrorNote message={members.error} onRetry={members.reload} />
        : !members.data ? <Loading message="Loading group members…" />
        : members.data.length ? <div className="tw"><table>
          <thead><tr><th>Member</th><th>Added</th><th>Expires</th></tr></thead>
          <tbody>{members.data.map((member) => (
            <tr key={member.username}>
              <td><b>{displayUser(member.username)}</b><br /><span className="mut">{titleOf(member.username) || member.username}</span></td>
              <td>{new Date(member.addedAt).toLocaleString()}</td>
              <td>{member.expiresAt ? new Date(member.expiresAt).toLocaleString() : "Never"}</td>
            </tr>
          ))}</tbody>
        </table></div>
        : <Empty title="No members yet">People appear here once their access to this group is approved.</Empty>}
      <div className="mact"><button className="btn ghost" onClick={onClose}>Close</button></div>
    </Modal>
  );
}

export function DirectoryPage() {
  const { user, toast, go } = usePortal();
  const [filter, setFilter] = useState("");
  const groups = useLoad(() => directoryApi.groups(user, filter), [user, filter]);
  const [groupLookup, setGroupLookup] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("");
  const [viewing, setViewing] = useState<DirectoryGroup | null>(null);
  const members = useLoad(
    () => selectedGroup ? directoryApi.members(user, selectedGroup) : Promise.resolve([]),
    [user, selectedGroup],
  );
  const [username, setUsername] = useState("");
  const [checkedUsername, setCheckedUsername] = useState("");
  const userGroups = useLoad(
    () => checkedUsername ? directoryApi.groupsForUser(user, checkedUsername) : Promise.resolve([]),
    [user, checkedUsername],
  );
  const [ktGroup, setKtGroup] = useState("");
  const [ktUsername, setKtUsername] = useState("");
  const [checkedKtUser, setCheckedKtUser] = useState("");
  const knowledgeTransfers = useLoad(
    () => ktGroup && checkedKtUser ? directoryApi.knowledgeTransfers(user, ktGroup, checkedKtUser) : Promise.resolve([]),
    [user, ktGroup, checkedKtUser],
  );
  const [evidence, setEvidence] = useState<Record<string, string>>({});
  const [groupName, setGroupName] = useState("");
  const [description, setDescription] = useState("");
  const [requiredKts, setRequiredKts] = useState("");
  const [existingMembers, setExistingMembers] = useState("");
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");

  async function registerExisting() {
    if (!groupName.trim()) {
      setFailure("Enter an AD group name to register.");
      return;
    }
    setSaving(true);
    setFailure("");
    try {
      const saved = await directoryApi.registerExisting(user, {
        name: groupName.trim(),
        description: description.trim(),
        requiredKts: lines(requiredKts),
        members: lines(existingMembers),
      });
      setGroupName("");
      setDescription("");
      setRequiredKts("");
      setExistingMembers("");
      groups.reload();
      toast(`${saved.name} added to the local directory inventory`);
    } catch (e) {
      setFailure(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function updateKt(name: string, completed: boolean) {
    try {
      await directoryApi.updateKnowledgeTransfer(
        user, checkedKtUser, name, completed, completed ? (evidence[name] ?? "").trim() : "",
      );
      setEvidence((current) => ({ ...current, [name]: "" }));
      knowledgeTransfers.reload();
      toast(completed ? `${name} recorded complete for ${checkedKtUser}` : `${name} reopened for ${checkedKtUser}`);
    } catch (e) {
      setFailure(getErrorMessage(e));
    }
  }

  return (
    <>
      <div className="ph">
        <div>
          <h1>Directory groups</h1>
          <p className="lead">Local simulator only—this page does not connect to Active Directory, Intune, or PeopleHub.</p>
        </div>
        <button className="btn sm" onClick={() => go({ page: "catalog" })}>Request a group or access change</button>
      </div>

      <div className="alert" role="note">
        Group creation and membership changes requested through the catalogue still require the normal approvals.
        Required KTs are checked before membership is applied. Completion is recorded manually here until PeopleHub is integrated.
      </div>
      {failure && <div style={{ marginTop: 12 }}><ErrorNote message={failure} /></div>}

      <div className="grid">
        <section className="card">
          <h2>Register an existing group</h2>
          <p className="sub">Adds workbook/AD data to this local inventory only; it does not create or change an AD group.</p>
          <label className="f" htmlFor="register-group">Group name <i>*</i></label>
          <input className="fld" id="register-group" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
          <label className="f" htmlFor="register-description">Description</label>
          <textarea className="fld" id="register-description" value={description} onChange={(e) => setDescription(e.target.value)} />
          <label className="f" htmlFor="register-kts">Required KTs (one per line)</label>
          <textarea className="fld" id="register-kts" value={requiredKts} onChange={(e) => setRequiredKts(e.target.value)} />
          <label className="f" htmlFor="register-members">Current members (one username per line)</label>
          <textarea className="fld" id="register-members" value={existingMembers} onChange={(e) => setExistingMembers(e.target.value)} />
          <div className="acts"><button className="btn sm" disabled={saving} onClick={() => void registerExisting()}>
            {saving ? "Registering…" : "Register locally"}
          </button></div>
        </section>

        <section className="card">
          <h2>Find group members</h2>
          <p className="sub">Search using an AD group name.</p>
          <label className="f" htmlFor="member-group-name">Group name</label>
          <input className="fld" id="member-group-name" value={groupLookup} onChange={(e) => setGroupLookup(e.target.value)}
            list="directory-groups" />
          <datalist id="directory-groups">{(groups.data ?? []).map((group) => <option key={group.name} value={group.name} />)}</datalist>
          <div className="acts"><button className="btn sm" onClick={() => setSelectedGroup(groupLookup.trim())} disabled={!groupLookup.trim()}>
            Show members
          </button></div>
          {members.error ? <ErrorNote message={members.error} onRetry={members.reload} />
            : !selectedGroup ? <p className="hint">Enter a group name to list current simulator members.</p>
            : members.loading ? <Loading message="Loading group members…" />
            : <div className="tw"><table>
              <thead><tr><th>Username</th><th>Added</th><th>Expires</th></tr></thead>
              <tbody>{members.data?.length ? members.data.map((member) => (
                <tr key={member.username}><td>{member.username}</td><td>{new Date(member.addedAt).toLocaleString()}</td>
                  <td>{member.expiresAt ? new Date(member.expiresAt).toLocaleString() : "Never"}</td></tr>
              )) : <tr><td colSpan={3} className="mut">No members found</td></tr>}</tbody>
            </table></div>}
        </section>

        <section className="card">
          <h2>Find a user’s groups</h2>
          <p className="sub">Search using a username.</p>
          <form onSubmit={(e) => { e.preventDefault(); setCheckedUsername(username.trim()); }}>
            <label className="f" htmlFor="user-groups">Username</label>
            <input className="fld" id="user-groups" value={username} onChange={(e) => setUsername(e.target.value)} />
            <div className="acts"><button className="btn sm" disabled={!username.trim()}>Find groups</button></div>
          </form>
          {userGroups.error ? <ErrorNote message={userGroups.error} onRetry={userGroups.reload} />
            : !checkedUsername ? null
            : userGroups.loading ? <Loading message="Loading user groups…" />
            : userGroups.data?.length ? <ul className="pts">{userGroups.data.map((group) => (
              <li key={group.name}><b>{group.name}</b> {group.description}</li>
            ))}</ul> : <p className="hint">No groups found for {checkedUsername}.</p>}
        </section>

        <section className="card">
          <h2>Record KT completion</h2>
          <p className="sub">Enter completion evidence/reference from PeopleHub. This is a manual local record, not a PeopleHub check.</p>
          <label className="f" htmlFor="kt-group">Group</label>
          <input className="fld" id="kt-group" value={ktGroup} onChange={(e) => setKtGroup(e.target.value)} list="directory-groups" />
          <form onSubmit={(e) => { e.preventDefault(); setCheckedKtUser(ktUsername.trim()); }}>
            <label className="f" htmlFor="kt-user">Username</label>
            <input className="fld" id="kt-user" value={ktUsername} onChange={(e) => setKtUsername(e.target.value)} />
            <div className="acts"><button className="btn sm" disabled={!ktGroup.trim() || !ktUsername.trim()}>Check required KTs</button></div>
          </form>
          {knowledgeTransfers.error ? <ErrorNote message={knowledgeTransfers.error} onRetry={knowledgeTransfers.reload} />
            : !checkedKtUser ? null
            : knowledgeTransfers.loading ? <Loading message="Checking required KTs…" />
            : knowledgeTransfers.data?.length ? <div className="tw"><table>
              <thead><tr><th>Knowledge transfer</th><th>Status</th><th>Evidence reference</th><th></th></tr></thead>
              <tbody>{knowledgeTransfers.data.map((kt) => (
                <tr key={kt.name}>
                  <td>{kt.name}</td>
                  <td>{kt.completed ? "Complete" : "Incomplete"}</td>
                  <td>{kt.evidence ?? "—"}</td>
                  <td>{kt.completed
                    ? <button className="lnk" onClick={() => void updateKt(kt.name, false)}>Reopen</button>
                    : <div>
                      <input className="fld" aria-label={`Evidence for ${kt.name}`} value={evidence[kt.name] ?? ""}
                        onChange={(e) => setEvidence((current) => ({ ...current, [kt.name]: e.target.value }))} />
                      <button className="lnk" disabled={!(evidence[kt.name] ?? "").trim()}
                        onClick={() => void updateKt(kt.name, true)}>Mark complete</button>
                    </div>}
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
            : <Empty title="No KT prerequisites">This group has no required KTs configured.</Empty>}
        </section>
      </div>

      <h2 style={{ margin: "28px 0 12px" }}>Local group inventory</h2>
      <div className="search" style={{ margin: "0 0 16px", maxWidth: 480 }}>
        <input aria-label="Filter directory groups" placeholder="Filter groups by name" value={filter}
          onChange={(e) => setFilter(e.target.value)} />
      </div>
      {groups.error ? <ErrorNote message={groups.error} onRetry={groups.reload} />
        : !groups.data ? <Loading message="Loading groups…" />
        : groups.data.length ? <div className="tw"><table>
          <thead><tr><th>Group</th><th>Description</th><th>Admin</th><th>Required KTs</th><th>Members</th><th></th></tr></thead>
          <tbody>{groups.data.map((group) => (
            <tr key={group.name}>
              <td><b>{group.name}</b></td><td>{group.description}</td><td>{displayUser(group.owner) || "—"}</td>
              <td>{group.requiredKts.join(", ") || "None"}</td><td>{group.memberCount}</td>
              <td><button className="lnk" onClick={() => setViewing(group)}>View members</button></td>
            </tr>
          ))}</tbody>
        </table></div> : <Empty title="No groups in the local inventory">Register an existing group or request group creation through the catalogue.</Empty>}
      {viewing && <MembersModal group={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}
