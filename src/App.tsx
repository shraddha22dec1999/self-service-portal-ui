import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  Cloud,
  Code2,
  FileClock,
  FolderKanban,
  LayoutGrid,
  LoaderCircle,
  LogOut,
  Search,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { api } from "./api";
import type {
  AuditEntry,
  AuditVerification,
  Capability,
  CatalogueDetail,
  CatalogueSummary,
  Notification,
  PortalRequest,
  ProvisioningJob,
  RequestActivity,
  ServiceDetails,
} from "./types";
import "./App.css";

const identities = [
  { id: "shraddha", name: "Shraddha", role: "App Engg employee", team: "App Engg" },
  { id: "aman", name: "Aman", role: "App Engg employee", team: "App Engg" },
  { id: "deepesh", name: "Deepesh", role: "App Engg employee", team: "App Engg" },
  { id: "shreya", name: "Shreya", role: "App Engg employee", team: "App Engg" },
  { id: "sol_engg_lead", name: "Sol Engg Lead", role: "L1 approver", team: "Sol Engg" },
  { id: "manpreet", name: "Manpreet", role: "L2 approver", team: "Platform" },
  { id: "amit", name: "Amit", role: "Approver", team: "Platform" },
  { id: "super_admin_1", name: "Super Admin 1", role: "Super admin", team: "Platform" },
  { id: "super_admin_2", name: "Super Admin 2", role: "Super admin", team: "Platform" },
] as const;

type Page = "catalogues" | "mine" | "approvals" | "notifications" | "audit";

function storedIdentity(): string {
  const saved = window.localStorage.getItem("self-service-portal.identity");
  return identities.find((person) => person.id === saved)?.id ?? "";
}

function displayUser(id: string): string {
  return identities.find((person) => person.id === id)?.name ?? id;
}

function displayUsers(ids: string[]): string {
  return ids.map(displayUser).join(", ");
}

interface DashboardData {
  catalogues: CatalogueSummary[];
  mine: PortalRequest[];
  approvals: PortalRequest[];
  notifications: Notification[];
}

interface RequestDetails {
  request: PortalRequest;
  activity: RequestActivity[];
  jobs: ProvisioningJob[];
}

async function loadDashboard(user: string): Promise<DashboardData> {
  const [catalogues, mine, approvals, notifications] = await Promise.all([
    api.catalogues(user),
    api.requests(user, "mine"),
    api.requests(user, "approvals"),
    api.notifications(user),
  ]);
  return { catalogues, mine, approvals, notifications };
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function initials(user: string): string {
  return user
    .split(/[_\s]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function dateTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
}

function duration(request: PortalRequest): string {
  if (request.permanent) return "Permanent";
  const parts = [
    request.months > 0 ? `${request.months} ${request.months === 1 ? "month" : "months"}` : "",
    request.days > 0 ? `${request.days} ${request.days === 1 ? "day" : "days"}` : "",
  ].filter(Boolean);
  return parts.join(" ") || "Not specified";
}

function statusLabel(status: PortalRequest["status"]): string {
  return status.replaceAll("_", " ").toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase());
}

function decisionLabel(decision: "APPROVED" | "REJECTED"): string {
  return decision === "APPROVED" ? "Approved" : "Rejected";
}

function App() {
  const [identity, setIdentity] = useState(storedIdentity);
  const [page, setPage] = useState<Page>("catalogues");
  const [dashboard, setDashboard] = useState<DashboardData>({
    catalogues: [],
    mine: [],
    approvals: [],
    notifications: [],
  });
  const [loading, setLoading] = useState(
    () => Boolean(storedIdentity()),
  );
  const [actionBusy, setActionBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [showIdentityPicker, setShowIdentityPicker] = useState(false);
  const [catalogue, setCatalogue] = useState<{
    detail: CatalogueDetail;
    services: ServiceDetails;
  } | null>(null);
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [requestCapability, setRequestCapability] = useState<{
    catalogue: CatalogueSummary;
    capability: Capability;
  } | null>(null);
  const [requestDetails, setRequestDetails] = useState<RequestDetails | null>(null);
  const [requestLoading, setRequestLoading] = useState(false);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [auditIntegrity, setAuditIntegrity] = useState<AuditVerification | null>(null);
  const [analytics, setAnalytics] = useState<Record<string, number>>({});
  const [auditLoading, setAuditLoading] = useState(false);

  useEffect(() => {
    if (!identity) return;

    let active = true;
    Promise.all([api.me(identity), loadDashboard(identity)])
      .then(([me, data]) => {
        if (me.id !== identity) {
          throw new Error("The gateway returned a different identity. Sign in again.");
        }
        if (active) setDashboard(data);
      })
      .catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [identity, refreshKey]);

  useEffect(() => {
    if (!identity || page !== "audit") return;
    let active = true;
    Promise.all([api.audit(identity), api.verifyAudit(identity), api.analytics(identity)])
      .then(([entries, integrity, summary]) => {
        if (active) {
          setAuditEntries(entries);
          setAuditIntegrity(integrity);
          setAnalytics(summary);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause));
      })
      .finally(() => {
        if (active) setAuditLoading(false);
      });
    return () => {
      active = false;
    };
  }, [identity, page, refreshKey]);

  const unreadCount = dashboard.notifications.filter((notification) => !notification.read).length;
  const visibleCatalogues = useMemo(() => {
    const query = search.trim().toLowerCase();
    return dashboard.catalogues.filter((item) =>
      `${item.name} ${item.department} ${item.businessUnit} ${item.description}`
        .toLowerCase()
        .includes(query),
    );
  }, [dashboard.catalogues, search]);
  const visibleRequests = useMemo(() => {
    const source = page === "approvals" ? dashboard.approvals : dashboard.mine;
    const query = search.trim().toLowerCase();
    return source.filter((item) =>
      `${item.id} ${item.capability} ${item.option} ${item.catalogueId} ${displayUser(item.requester)}`
        .toLowerCase()
        .includes(query),
    );
  }, [dashboard.approvals, dashboard.mine, page, search]);

  function chooseIdentity(user: string) {
    window.localStorage.setItem("self-service-portal.identity", user);
    setError("");
    setSuccess("");
    setLoading(true);
    setShowIdentityPicker(false);
    setIdentity(user);
    setRefreshKey((key) => key + 1);
    setPage("catalogues");
  }

  function signOut() {
    window.localStorage.removeItem("self-service-portal.identity");
    setIdentity("");
    setDashboard({ catalogues: [], mine: [], approvals: [], notifications: [] });
    setLoading(false);
    setPage("catalogues");
    setSearch("");
    setError("");
    setSuccess("");
  }

  async function performAction(action: () => Promise<void>) {
    setActionBusy(true);
    setError("");
    setSuccess("");
    try {
      await action();
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setActionBusy(false);
    }
  }

  async function reloadDashboard() {
    const data = await loadDashboard(identity);
    setDashboard(data);
  }

  async function openCatalogue(id: string) {
    setError("");
    setCatalogueLoading(true);
    setCatalogue(null);
    setRequestCapability(null);
    try {
      const [detail, services] = await Promise.all([
        api.catalogue(identity, id),
        api.serviceDetails(identity, id),
      ]);
      setCatalogue({ detail, services });
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setCatalogueLoading(false);
    }
  }

  async function openRequest(id: string): Promise<boolean> {
    setRequestLoading(true);
    setRequestDetails(null);
    setError("");
    try {
      const [request, activity, jobs] = await Promise.all([
        api.request(identity, id),
        api.activity(identity, id),
        api.jobs(identity, id),
      ]);
      setRequestDetails({ request, activity, jobs });
      return true;
    } catch (cause) {
      setError(getErrorMessage(cause));
      return false;
    } finally {
      setRequestLoading(false);
    }
  }

  async function updateRequest(id: string, update: () => Promise<PortalRequest>) {
    await performAction(async () => {
      await update();
      await reloadDashboard();
      if (await openRequest(id)) setSuccess("Request updated.");
    });
  }

  async function markRead(notification: Notification) {
    await performAction(async () => {
      await api.markNotificationRead(identity, notification.id);
      await reloadDashboard();
      setSuccess("Notification marked as read.");
    });
  }

  if (!identity) {
    return (
      <SignIn
        onChoose={chooseIdentity}
        error={error}
        loading={loading}
      />
    );
  }

  const currentUser = identities.find((person) => person.id === identity);
  const navigation: { id: Page; label: string; icon: typeof LayoutGrid; count?: number }[] = [
    { id: "catalogues", label: "Service catalogue", icon: LayoutGrid },
    { id: "mine", label: "My requests", icon: FolderKanban },
    { id: "approvals", label: "Approvals", icon: ShieldCheck, count: dashboard.approvals.length },
    { id: "notifications", label: "Notifications", icon: Bell, count: unreadCount },
    { id: "audit", label: "Activity & audit", icon: FileClock },
  ];

  return (
    <div className="portal-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => {
          event.preventDefault();
          setPage("catalogues");
        }}>
          <span className="brand-mark" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>
            <strong>Mishcon</strong>
            <small>SELF-SERVICE PORTAL</small>
          </span>
        </a>

        <div className="nav-label">Workspace</div>
        <nav className="primary-nav" aria-label="Portal sections">
          {navigation.map(({ id, label, icon: Icon, count }) => (
            <button
              className={`nav-item ${page === id ? "active" : ""}`}
              key={id}
              onClick={() => {
                setPage(id);
                setSearch("");
                setError("");
                if (id === "audit") setAuditLoading(true);
              }}
            >
              <Icon size={17} />
              <span>{label}</span>
              {count !== undefined && count > 0 && <span className="nav-count">{count}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-note">
          <ShieldCheck size={16} />
          <span>Approvals are checked by OPA policy.</span>
        </div>

        <div className="sidebar-bottom">
          <button className="identity-button" onClick={() => setShowIdentityPicker(true)}>
            <span className="avatar">{initials(displayUser(identity))}</span>
            <span className="identity-copy">
              <strong>{currentUser?.name ?? displayUser(identity)}</strong>
              <small>{currentUser?.role ?? "Local demo identity"}</small>
            </span>
            <ChevronDown size={15} />
          </button>
          <button className="sign-out" onClick={signOut}>
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{navigation.find((item) => item.id === page)?.label}</strong>
          </div>
          <div className="topbar-actions">
            <span className="local-mode"><i /> Local demo</span>
            <button className="icon-button" aria-label="Open notifications" onClick={() => setPage("notifications")}>
              <Bell size={18} />
              {unreadCount > 0 && <span className="notification-dot">{unreadCount}</span>}
            </button>
            <button className="top-user" onClick={() => setShowIdentityPicker(true)} aria-label="Switch identity">
              {initials(displayUser(identity))}
            </button>
          </div>
        </header>

        <main className="content">
          {error && (
            <div className="alert alert-error" role="alert">
              <XCircle size={17} />
              <span>{error}</span>
              <button onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button>
            </div>
          )}
          {success && (
            <div className="alert alert-success" role="status">
              <CheckCircle2 size={17} />
              <span>{success}</span>
              <button onClick={() => setSuccess("")} aria-label="Dismiss message"><X size={15} /></button>
            </div>
          )}

          {loading ? (
            <LoadingState message="Connecting to the portal services…" />
          ) : page === "catalogues" ? (
            <section>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">YOUR WORKSPACE, CONNECTED</div>
                  <h1>Good to see you, {identity.replaceAll("_", " ")}</h1>
                  <p>Discover team services, request access, and follow approvals in one place.</p>
                </div>
                <button className="button button-primary" onClick={() => setPage("mine")}>
                  <FolderKanban size={16} />
                  My requests
                </button>
              </div>

              <div className="stats-grid">
                <StatCard icon={FolderKanban} label="My requests" value={dashboard.mine.length} note="Across all statuses" />
                <StatCard icon={Clock3} label="Awaiting my approval" value={dashboard.approvals.length} note="Assigned by policy" />
                <StatCard icon={Bell} label="Unread notifications" value={unreadCount} note="Updates from the portal" />
                <StatCard icon={ShieldCheck} label="Policy decisions" value="OPA" note="Applied by backend services" />
              </div>

              <div className="section-heading">
                <div>
                  <span className="eyebrow">FIND A SERVICE</span>
                  <h2>Explore catalogues</h2>
                </div>
                <label className="search-field">
                  <Search size={16} />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search catalogues"
                    aria-label="Search catalogues"
                  />
                </label>
              </div>
              {dashboard.catalogues.length === 0 ? (
                <EmptyState title="No catalogues available" detail="OPA has not made any catalogues visible to this identity." />
              ) : visibleCatalogues.length === 0 ? (
                <EmptyState title="No matching catalogues" detail="Try changing your search." />
              ) : (
                <div className="catalogue-grid">
                  {visibleCatalogues.map((item, index) => (
                    <CatalogueCard
                      key={item.id}
                      catalogue={item}
                      index={index}
                      onOpen={() => void openCatalogue(item.id)}
                    />
                  ))}
                </div>
              )}

              <div className="section-heading recent-heading">
                <div>
                  <span className="eyebrow">KEEP TRACK</span>
                  <h2>Recent requests</h2>
                </div>
                <button className="text-button" onClick={() => setPage("mine")}>
                  View all <ArrowRight size={15} />
                </button>
              </div>
              <RequestTable requests={dashboard.mine.slice(0, 4)} onOpen={(id) => void openRequest(id)} />
            </section>
          ) : page === "mine" || page === "approvals" ? (
            <section>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">{page === "approvals" ? "DECISIONS" : "YOUR WORKSPACE"}</div>
                  <h1>{page === "approvals" ? "Approval queue" : "My requests"}</h1>
                  <p>
                    {page === "approvals"
                      ? "Requests waiting for a decision from this identity."
                      : "Follow each request from submission through provisioning."}
                  </p>
                </div>
                <label className="search-field">
                  <Search size={16} />
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search requests"
                    aria-label="Search requests"
                  />
                </label>
              </div>
              <RequestTable
                requests={visibleRequests}
                onOpen={(id) => void openRequest(id)}
                emptyTitle={page === "approvals" ? "Nothing to approve" : "No requests yet"}
                emptyDetail={page === "approvals" ? "New requests assigned to you will appear here." : "Choose a catalogue service to get started."}
              />
            </section>
          ) : page === "notifications" ? (
            <section>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">UPDATES</div>
                  <h1>Notifications</h1>
                  <p>Approval decisions and service updates for {identity}.</p>
                </div>
              </div>
              {dashboard.notifications.length === 0 ? (
                <EmptyState title="No notifications" detail="Updates about your requests will appear here." />
              ) : (
                <div className="notification-list">
                  {dashboard.notifications.map((notification) => (
                    <article className={`notification-card ${notification.read ? "" : "unread"}`} key={notification.id}>
                      <span className="notification-icon"><Bell size={17} /></span>
                      <div className="notification-copy">
                        <div className="notification-title">
                          <strong>{notification.subject}</strong>
                          {!notification.read && <span className="unread-label">New</span>}
                        </div>
                        <p>{notification.body}</p>
                        <time>{dateTime(notification.createdAt)}</time>
                      </div>
                      {!notification.read && (
                        <button className="button button-outline button-small" disabled={actionBusy} onClick={() => void markRead(notification)}>
                          Mark read
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <section>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">GOVERNANCE</div>
                  <h1>Activity & audit</h1>
                  <p>Review the audit trail and verify its integrity.</p>
                </div>
                <button className="button button-outline" onClick={() => {
                  setAuditLoading(true);
                  setError("");
                  setRefreshKey((key) => key + 1);
                }}>
                  <Activity size={16} />
                  Refresh
                </button>
              </div>
              {auditLoading ? (
                <LoadingState message="Loading audit records…" />
              ) : (
                <>
                  <div className="audit-summary">
                    <div className={`integrity-card ${auditIntegrity?.intact ? "intact" : "broken"}`}>
                      {auditIntegrity?.intact ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
                      <span>
                        <strong>{auditIntegrity?.intact ? "Audit chain intact" : "Audit chain needs review"}</strong>
                        <small>
                          {auditIntegrity?.intact
                            ? "Hash verification passed."
                            : `First broken sequence: ${auditIntegrity?.firstBrokenSeq ?? "unknown"}`}
                        </small>
                      </span>
                    </div>
                    <div className="analytics-card">
                      <span className="eyebrow">EVENTS RECORDED</span>
                      <strong>{auditEntries.length}</strong>
                      <small>{Object.entries(analytics).map(([name, count]) => `${name}: ${count}`).join(" · ") || "No events yet"}</small>
                    </div>
                  </div>
                  <AuditTable entries={auditEntries} onOpen={(id) => void openRequest(id)} />
                </>
              )}
            </section>
          )}
        </main>
      </div>

      {catalogueLoading && (
        <Modal title="Loading catalogue" onClose={() => setCatalogueLoading(false)}>
          <LoadingState message="Checking catalogue access…" />
        </Modal>
      )}
      {catalogue && (
        <CatalogueModal
          catalogue={catalogue.detail}
          services={catalogue.services}
          onClose={() => setCatalogue(null)}
          onRequest={(id) => {
            const capability = catalogue.detail.capabilities.find((item) => item.id === id);
            if (capability) {
              setRequestCapability({
                catalogue: catalogue.detail.catalogue,
                capability,
              });
            }
            setCatalogue(null);
          }}
        />
      )}
      {requestCapability && (
        <RequestModal
          catalogue={requestCapability.catalogue}
          capability={requestCapability.capability}
          busy={actionBusy}
          onClose={() => setRequestCapability(null)}
          onSubmit={(input) => {
            void performAction(async () => {
              const created = await api.createRequest(identity, input);
              await reloadDashboard();
              setRequestCapability(null);
              setPage("mine");
              if (await openRequest(created.id)) {
                setSuccess(`Request ${created.id} submitted. OPA assigned its approval path.`);
              }
            });
          }}
        />
      )}
      {(requestLoading || requestDetails) && (
        <Modal
          title={requestDetails?.request.id ?? "Loading request"}
          onClose={() => {
            setRequestDetails(null);
            setRequestLoading(false);
          }}
          wide
        >
          {requestLoading || !requestDetails ? (
            <LoadingState message="Loading request details…" />
          ) : (
            <RequestModalContent
              details={requestDetails}
              identity={identity}
              busy={actionBusy}
              onDecision={(decision, comment) =>
                void updateRequest(requestDetails.request.id, () =>
                  api.decide(identity, requestDetails.request.id, decision, comment),
                )
              }
              onCancel={() =>
                void updateRequest(requestDetails.request.id, () =>
                  api.cancel(identity, requestDetails.request.id),
                )
              }
              onDelegate={(to) =>
                void updateRequest(requestDetails.request.id, () =>
                  api.delegate(identity, requestDetails.request.id, to),
                )
              }
              onRetry={(jobId) =>
                void updateRequest(requestDetails.request.id, () =>
                  api.retryJob(identity, jobId).then(() => api.request(identity, requestDetails.request.id)),
                )
              }
            />
          )}
        </Modal>
      )}
      {showIdentityPicker && (
        <Modal title="Switch local identity" onClose={() => setShowIdentityPicker(false)}>
          <p className="modal-intro">
            Local identities are for development only. The gateway receives the selected user ID;
            this is not SSO authentication.
          </p>
          <div className="identity-list">
            {identities.map((person) => (
              <button
                className={`identity-option ${identity === person.id ? "selected" : ""}`}
                key={person.id}
                onClick={() => chooseIdentity(person.id)}
              >
                <span className="avatar">{initials(person.name)}</span>
                <span><strong>{person.name}</strong><small>{person.role} · {person.team}</small></span>
                {identity === person.id && <Check size={17} />}
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

function SignIn({ onChoose, error, loading }: { onChoose: (id: string) => void; error: string; loading: boolean }) {
  return (
    <main className="sign-in">
      <section className="sign-in-card">
        <div className="brand sign-in-brand">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
          <span><strong>Mishcon</strong><small>SELF-SERVICE PORTAL</small></span>
        </div>
        <div className="sign-in-copy">
          <span className="eyebrow">LOCAL DEVELOPMENT</span>
          <h1>Welcome to your workspace</h1>
          <p>Choose a sample identity to explore services, submit requests and review approvals.</p>
        </div>
        <div className="local-warning">
          <ShieldCheck size={19} />
          <span><strong>Local demo sign-in</strong><small>This identity picker is not authentication. Do not expose it beyond localhost.</small></span>
        </div>
        {error && <div className="alert alert-error" role="alert"><XCircle size={17} />{error}</div>}
        <div className="sign-in-list">
          {identities.map((person) => (
            <button key={person.id} disabled={loading} onClick={() => onChoose(person.id)}>
              <span className="avatar">{initials(person.name)}</span>
              <span><strong>{person.name}</strong><small>{person.role} · {person.team}</small></span>
              {loading ? <LoaderCircle className="spin" size={17} /> : <ArrowRight size={17} />}
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}

function StatCard({ icon: Icon, label, value, note }: { icon: typeof LayoutGrid; label: string; value: string | number; note: string }) {
  return (
    <article className="stat-card">
      <div className="stat-top"><span className="stat-icon"><Icon size={17} /></span><span>{label}</span></div>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </article>
  );
}

function CatalogueCard({ catalogue, index, onOpen }: { catalogue: CatalogueSummary; index: number; onOpen: () => void }) {
  const icons = [Users, Cloud, Code2, BookOpen, FolderKanban];
  const Icon = icons[index % icons.length] ?? LayoutGrid;
  return (
    <article className="catalogue-card">
      <div className="catalogue-card-top">
        <span className={`catalogue-icon tone-${index % 4}`}><Icon size={20} /></span>
        <span className="category-tag">{catalogue.department}</span>
      </div>
      <h3>{catalogue.name}</h3>
      <p>{catalogue.description}</p>
      <div className="catalogue-meta">
        <span>{catalogue.capabilityCount} {catalogue.capabilityCount === 1 ? "service" : "services"}</span>
        <span>{catalogue.businessUnit}</span>
      </div>
      <div className="catalogue-footer">
        <span><small>L1</small>{catalogue.l1}<small>L2</small>{catalogue.l2}</span>
        <button className="text-button" onClick={onOpen}>Explore <ArrowRight size={15} /></button>
      </div>
    </article>
  );
}

function RequestTable({
  requests,
  onOpen,
  emptyTitle = "No requests found",
  emptyDetail = "Try another search or check back later.",
}: {
  requests: PortalRequest[];
  onOpen: (id: string) => void;
  emptyTitle?: string;
  emptyDetail?: string;
}) {
  if (requests.length === 0) return <EmptyState title={emptyTitle} detail={emptyDetail} />;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>Request</th><th>Requester</th><th>Status</th><th>Approver / next step</th><th>Submitted</th><th /></tr></thead>
        <tbody>
          {requests.map((request) => {
            const current = request.steps.find((step) => step.current);
            return (
              <tr key={request.id}>
                <td><strong>{request.capability}</strong><small>{request.id} · {request.option}</small></td>
                <td>{displayUser(request.requester)}</td>
                <td><StatusBadge status={request.status} /></td>
                <td>{current ? `${current.level}: ${displayUsers(current.assignees)}` : "—"}</td>
                <td>{dateTime(request.createdAt)}</td>
                <td><button className="row-action" aria-label={`Open ${request.id}`} onClick={() => onOpen(request.id)}><ChevronRight size={17} /></button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function StatusBadge({ status }: { status: PortalRequest["status"] }) {
  return <span className={`status-badge status-${status.toLowerCase()}`}>{statusLabel(status)}</span>;
}

function AuditTable({ entries, onOpen }: { entries: AuditEntry[]; onOpen: (id: string) => void }) {
  if (entries.length === 0) return <EmptyState title="No audit events yet" detail="Service actions will be recorded here." />;
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Message</th><th>Request</th></tr></thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.seq}>
              <td>{dateTime(entry.time)}</td>
              <td>{displayUser(entry.actor)}</td>
              <td><code>{entry.action}</code></td>
              <td>{entry.message}</td>
              <td>{entry.requestId ? <button className="text-button" onClick={() => onOpen(entry.requestId!)}>{entry.requestId}</button> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CatalogueModal({
  catalogue,
  services,
  onClose,
  onRequest,
}: {
  catalogue: CatalogueDetail;
  services: ServiceDetails;
  onClose: () => void;
  onRequest: (capabilityId: number) => void;
}) {
  const [tab, setTab] = useState<"services" | "tools">("services");
  return (
    <Modal title={catalogue.catalogue.name} description={`${catalogue.catalogue.department} · ${catalogue.catalogue.businessUnit}`} onClose={onClose} wide>
      <p className="catalogue-description">{catalogue.catalogue.description}</p>
      <div className="detail-meta">
        <span><small>Catalogue owner</small>{catalogue.catalogue.creator}</span>
        <span><small>L1 approver</small>{catalogue.catalogue.l1}</span>
        <span><small>L2 approver</small>{catalogue.catalogue.l2}</span>
        <span><small>Visible to</small>{catalogue.catalogue.visibleTo.join(", ") || "Owner and approvers"}</span>
      </div>
      <div className="tab-row" role="tablist">
        <button className={tab === "services" ? "selected" : ""} onClick={() => setTab("services")}>Services ({catalogue.capabilities.length})</button>
        <button className={tab === "tools" ? "selected" : ""} onClick={() => setTab("tools")}>Tools & resources ({services.toolsAndResources.length})</button>
      </div>
      {tab === "services" ? (
        <div className="capability-list">
          {catalogue.capabilities.map((capability) => (
            <article className="capability-card" key={capability.id}>
              <div className="capability-heading">
                <div><h3>{capability.name}</h3><span className={`risk risk-${capability.risk.toLowerCase()}`}>{capability.risk} risk</span></div>
                <button className="button button-primary button-small" onClick={() => onRequest(capability.id)}>Request access</button>
              </div>
              <p>{capability.description}</p>
              <div className="chip-list">{capability.options.map((option) => <span className="chip" key={option}>{option}</span>)}</div>
            </article>
          ))}
        </div>
      ) : services.toolsAndResources.length === 0 ? (
        <EmptyState title="No tools or resources listed" detail="This catalogue has no additional service links." />
      ) : (
        <div className="tool-list">
          {services.toolsAndResources.map((tool) => (
            <a className="tool-card" href={tool.url} key={`${tool.name}-${tool.tool}`} target="_blank" rel="noreferrer">
              <span className="tool-icon"><BookOpen size={17} /></span>
              <span><strong>{tool.name}</strong><small>{tool.tool} · {tool.category} · {tool.description}</small></span>
              <ArrowRight size={16} />
            </a>
          ))}
        </div>
      )}
      <div className="modal-footer">
        <button className="button button-outline" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}

function RequestModal({
  catalogue,
  capability,
  busy,
  onClose,
  onSubmit,
}: {
  catalogue: CatalogueSummary;
  capability: Capability;
  busy: boolean;
  onClose: () => void;
  onSubmit: (input: {
    catalogueId: string;
    capability: string;
    option: string;
    justification: string;
    backupOwner: string;
    permanent: boolean;
    months: number;
    days: number;
  }) => void;
}) {
  const [option, setOption] = useState(capability.options[0] ?? "");
  const [backupOwner, setBackupOwner] = useState("");
  const [justification, setJustification] = useState("");
  const [months, setMonths] = useState(1);
  const [days, setDays] = useState(0);
  const [permanent, setPermanent] = useState(false);
  const [formError, setFormError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!permanent && months === 0 && days === 0) {
      setFormError("Choose at least one day or one month, or select permanent access.");
      return;
    }
    if (!option || !backupOwner.trim() || justification.trim().length < 5) {
      setFormError("Choose an option, provide a backup owner, and add a justification of at least five characters.");
      return;
    }
    setFormError("");
    onSubmit({
      catalogueId: catalogue.id,
      capability: capability.name,
      option,
      justification: justification.trim(),
      backupOwner: backupOwner.trim(),
      permanent,
      months: permanent ? 0 : months,
      days: permanent ? 0 : days,
    });
  }

  return (
    <Modal title={`Request ${capability.name}`} description={`${catalogue.name} · ${capability.risk} risk`} onClose={onClose}>
      <form className="request-form" onSubmit={submit}>
        <label className="form-field">Access option
          <select value={option} onChange={(event) => setOption(event.target.value)} required>
            {capability.options.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="form-field">Backup owner
          <input value={backupOwner} onChange={(event) => setBackupOwner(event.target.value)} placeholder="e.g. aman" required minLength={2} />
          <small>Another colleague who can take over this access.</small>
        </label>
        <div className="duration-fields">
          <label className="form-field">Months
            <input type="number" min={0} max={24} value={months} disabled={permanent} onChange={(event) => setMonths(Number(event.target.value))} />
          </label>
          <label className="form-field">Days
            <input type="number" min={0} max={30} value={days} disabled={permanent} onChange={(event) => setDays(Number(event.target.value))} />
          </label>
        </div>
        <label className="checkbox-field">
          <input type="checkbox" checked={permanent} onChange={(event) => setPermanent(event.target.checked)} />
          <span>Permanent access</span>
        </label>
        <label className="form-field">Business justification
          <textarea value={justification} onChange={(event) => setJustification(event.target.value)} minLength={5} maxLength={1000} rows={4} required placeholder="Explain why this access is needed." />
        </label>
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <div className="approval-note"><ShieldCheck size={18} /><span>OPA will validate this request and route it to the required approvers. The sample connector does not provision external systems.</span></div>
        <div className="modal-footer">
          <button type="button" className="button button-outline" onClick={onClose}>Cancel</button>
          <button className="button button-primary" disabled={busy} type="submit">{busy ? <LoaderCircle className="spin" size={16} /> : null} Submit request</button>
        </div>
      </form>
    </Modal>
  );
}

function RequestModalContent({
  details,
  identity,
  busy,
  onDecision,
  onCancel,
  onDelegate,
  onRetry,
}: {
  details: RequestDetails;
  identity: string;
  busy: boolean;
  onDecision: (decision: "APPROVED" | "REJECTED", comment: string) => void;
  onCancel: () => void;
  onDelegate: (to: string) => void;
  onRetry: (jobId: number) => void;
}) {
  const { request, activity, jobs } = details;
  const [comment, setComment] = useState("");
  const [delegateTo, setDelegateTo] = useState("");
  const [showDelegate, setShowDelegate] = useState(false);
  const currentStep = request.steps.find((step) => step.current);
  const canDecide = request.status === "PENDING_APPROVAL" && currentStep?.assignees.includes(identity);
  const canCancel = request.status === "PENDING_APPROVAL" && request.requester === identity;

  return (
    <div className="request-detail">
      <div className="detail-summary">
        <div><span className="eyebrow">REQUEST</span><h2>{request.capability}</h2><p>{request.id} · {request.catalogueId} · {request.option}</p></div>
        <StatusBadge status={request.status} />
      </div>
      <div className="detail-grid">
        <DetailItem label="Requested by" value={displayUser(request.requester)} />
        <DetailItem label="Backup owner" value={displayUser(request.backupOwner)} />
        <DetailItem label="Access duration" value={duration(request)} />
        <DetailItem label="Submitted" value={dateTime(request.createdAt)} />
      </div>
      <DetailItem label="Business justification" value={request.justification} />
      <section className="timeline-section">
        <h3>Approval path</h3>
        <div className="timeline">
          <div className="timeline-entry complete"><span><Check size={14} /></span><div><strong>Request submitted</strong><small>{dateTime(request.createdAt)} · {displayUser(request.requester)}</small></div></div>
          {request.steps.map((step) => (
            <div className={`timeline-entry ${step.decision ? "complete" : step.current ? "current" : ""}`} key={`${step.level}-${step.assignees.join("-")}`}>
              <span>{step.decision ? <Check size={14} /> : step.current ? <Clock3 size={14} /> : <span className="timeline-dot" />}</span>
              <div><strong>{step.level} · {displayUsers(step.assignees)}</strong><small>{step.decision ? `${decisionLabel(step.decision)} by ${step.decidedBy ? displayUser(step.decidedBy) : "approver"}${step.comment ? ` · ${step.comment}` : ""}` : step.current ? "Awaiting decision" : "Not started"}</small></div>
            </div>
          ))}
          {jobs.map((job) => (
            <div className={`timeline-entry ${job.status === "SUCCEEDED" ? "complete" : ""}`} key={job.id}>
              <span>{job.status === "SUCCEEDED" ? <Check size={14} /> : <Activity size={14} />}</span>
              <div><strong>Provisioning · {job.status}</strong><small>{job.message} · {dateTime(job.createdAt)}</small>
                {job.status === "FAILED" && <button className="text-button" disabled={busy} onClick={() => onRetry(job.id)}>Retry job <ArrowRight size={14} /></button>}
              </div>
            </div>
          ))}
        </div>
      </section>
      {canDecide && (
        <section className="decision-panel">
          <h3>Your decision</h3>
          <label className="form-field">Comment <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={3} placeholder="Optional for approval; required to reject." /></label>
          <div className="decision-actions">
            <button className="button button-danger" disabled={busy || !comment.trim()} onClick={() => onDecision("REJECTED", comment.trim())}><XCircle size={16} /> Reject</button>
            <button className="button button-primary" disabled={busy} onClick={() => onDecision("APPROVED", comment.trim())}><Check size={16} /> Approve</button>
            <button className="button button-outline" disabled={busy} onClick={() => setShowDelegate((open) => !open)}>Delegate</button>
          </div>
          {showDelegate && (
            <form className="delegate-form" onSubmit={(event) => {
              event.preventDefault();
              if (delegateTo.trim()) onDelegate(delegateTo.trim());
            }}>
              <label className="form-field">Delegate to user ID
                <input value={delegateTo} onChange={(event) => setDelegateTo(event.target.value)} placeholder="e.g. aman" required />
              </label>
              <button className="button button-outline button-small" disabled={busy} type="submit">Confirm delegation</button>
            </form>
          )}
        </section>
      )}
      {canCancel && <div className="modal-footer"><button className="button button-outline" disabled={busy} onClick={onCancel}>Cancel request</button></div>}
      <section className="timeline-section">
        <h3>Activity</h3>
        {activity.length === 0 ? <p className="muted">No activity recorded yet.</p> : (
          <div className="activity-list">
            {activity.map((item) => <div key={`${item.seq}-${item.time}`}><span>{item.action}</span><small>{displayUser(item.actor)} · {dateTime(item.time)}{item.message ? ` · ${item.message}` : ""}</small></div>)}
          </div>
        )}
      </section>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return <div className="detail-item"><small>{label}</small><span>{value}</span></div>;
}

function Modal({
  title,
  description,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
          <button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button>
        </header>
        <div className="modal-body">{children}</div>
      </section>
    </div>
  );
}

function LoadingState({ message }: { message: string }) {
  return <div className="loading-state"><LoaderCircle className="spin" size={21} /><span>{message}</span></div>;
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><span className="empty-icon"><Users size={20} /></span><strong>{title}</strong><p>{detail}</p></div>;
}

export default App;
