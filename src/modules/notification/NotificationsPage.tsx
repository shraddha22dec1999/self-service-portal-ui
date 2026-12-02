import { fmt, getErrorMessage } from "../../core/format";
import { humanize } from "../../core/identity";
import { usePortal } from "../../core/portal";
import { Empty, Icon } from "../../core/ui";
import { notificationApi } from "./api";

/** Approval and provisioning updates for the signed-in person (notification-service). */
export function NotificationsPage() {
  const { user, data, reloadData, toast } = usePortal();
  async function markRead(id: number) {
    try {
      await notificationApi.markRead(user, id);
      await reloadData();
    } catch (e) {
      toast(getErrorMessage(e));
    }
  }
  return (
    <>
      <div className="ph"><div><h1>Notifications</h1><p className="lead">Approval decisions and service updates for you.</p></div></div>
      {data.notifications.length === 0 ? <Empty title="No notifications">Updates about your requests appear here.</Empty>
        : data.notifications.map((n) => (
          <article key={n.id} className={`notif ${n.read ? "" : "unread"}`}>
            <Icon name="bell" />
            <div className="grow">
              <b>{n.subject}</b> {!n.read && <span className="badge high">New</span>}
              <p style={{ color: "var(--ink2)", marginTop: 4 }}>{humanize(n.body)}</p>
              <span className="mono mut">{fmt(n.createdAt)}</span>
            </div>
            {!n.read && <button className="btn ghost sm" onClick={() => void markRead(n.id)}>Mark read</button>}
          </article>
        ))}
    </>
  );
}
