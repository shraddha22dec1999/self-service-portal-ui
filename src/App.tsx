import { useCallback, useEffect, useMemo, useState } from "react";
import { bffApi } from "./bff/api";
import type { DashboardData, Profile } from "./bff/types";
import { getErrorMessage } from "./core/format";
import { clearIdentity, displayUser, initials, saveIdentity, setDirectory, storedIdentity } from "./core/identity";
import { MENUS, PortalContext, ROLE_LABEL, type Page, type Portal, type Route } from "./core/portal";
import { Brand, ErrorNote, Icon, Loading } from "./core/ui";
import { AuditPage } from "./modules/audit/AuditPage";
import { CatalogPage } from "./modules/catalogue/CatalogPages";
import { CatalogCreationPage, ServiceDetailsPage } from "./modules/catalogue/ServicePages";
import { DirectoryPage } from "./modules/directory/DirectoryPage";
import { HomePage } from "./modules/home/HomePage";
import { KnowledgePage } from "./modules/knowledge/KnowledgePage";
import { NotificationsPage } from "./modules/notification/NotificationsPage";
import { AnalyticsPage, ApprovalsPage, DelegationPage, MyRequestsPage } from "./modules/request/RequestPages";
import { Login, OpaConfigPage, ProfilePage } from "./shell/ShellPages";
import "./App.css";

/** A second refresh after an action picks up what Kafka delivers a moment later (audit, notifications, provisioning). */
const FOLLOW_UP_MS = 1500;
/** While the tab is visible, check for changes made elsewhere (other people, other tabs). */
const POLL_MS = 5000;

/** Why someone OPA does not list as an active employee cannot sign in. */
function notActive(profile: Profile): string {
  return profile.left
    ? `${displayUser(profile.id)} has left the organisation and can no longer sign in.`
    : `${displayUser(profile.id)} is not an active employee in the portal.`;
}

/** True when nothing changed, so the old object can be kept and screens built on it do not reload. */
function unchanged<T>(prev: T | null, next: T): boolean {
  return prev !== null && JSON.stringify(prev) === JSON.stringify(next);
}

/**
 * The portal shell: sign-in, sidebar, routing and toasts. Menus come from OPA (via the BFF's
 * /api/v1/me). Each screen lives in the module of the microservice it belongs to.
 */
function App() {
  const demoLimited = import.meta.env.VITE_DEMO_LIMITED === "true";
  const [user, setUser] = useState(storedIdentity);
  const [me, setMe] = useState<Profile | null>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [route, setRoute] = useState<Route>({ page: "home" });
  const [navOpen, setNavOpen] = useState(false);
  const [signing, setSigning] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [toastText, setToastText] = useState("");
  const toast = useCallback((message: string) => setToastText(message), []);
  // Bumped when the people list changes (joiners, leavers), so every screen shows the new list.
  const [, setDirectoryVersion] = useState(0);
  const refreshDirectory = useCallback(() => bffApi.directory()
    .then((d) => { if (setDirectory(d)) setDirectoryVersion((n) => n + 1); })
    .catch(() => { /* keep the list we have; the dashboard refresh reports connection problems */ }), []);

  // The sign-in list needs the people before anyone signs in.
  useEffect(() => {
    void refreshDirectory();
  }, [refreshDirectory]);

  // Hide the toast a few seconds after it last changed.
  useEffect(() => {
    if (!toastText) return;
    const timer = window.setTimeout(() => setToastText(""), 3600);
    return () => window.clearTimeout(timer);
  }, [toastText]);

  const load = useCallback(async (id: string) => {
    const [profile, dashboard] = await Promise.all([bffApi.me(id), bffApi.dashboard(id)]);
    if (profile.id !== id) throw new Error("The portal returned a different identity. Sign in again.");
    if (!profile.known) throw new Error(notActive(profile));
    setMe(profile);
    setData(dashboard);
  }, []);

  // Restore a saved session on first load.
  useEffect(() => {
    if (!user || me) return;
    load(user).catch((e: unknown) => {
      clearIdentity();
      setUser("");
      setLoginError(getErrorMessage(e));
    });
  }, [user, me, load]);

  /** Apply a fresh dashboard. force: always hand screens a new object so their own data reloads too. */
  const applyDashboard = useCallback((next: DashboardData, force: boolean) => {
    setData((prev) => (!force && unchanged(prev, next) ? prev : next));
    setLoadError("");
  }, []);

  // Every action bumps this; an effect below refreshes once more a moment later.
  const [followUps, setFollowUps] = useState(0);

  // After an action: refresh now, then once more when Kafka has caught up.
  const reloadData = useCallback(async () => {
    if (!user) return;
    void refreshDirectory();
    try {
      applyDashboard(await bffApi.dashboard(user), true);
    } catch (e) {
      setLoadError(getErrorMessage(e));
    }
    setFollowUps((n) => n + 1);
  }, [user, applyDashboard, refreshDirectory]);

  const signOut = useCallback((reason = "") => {
    clearIdentity();
    setUser("");
    setMe(null);
    setData(null);
    setNavOpen(false);
    setLoginError(reason);
  }, []);

  const signedIn = Boolean(user && me && data);

  // Keep the screens current: refresh when the tab comes back into view, and check for changes
  // made elsewhere while it is visible. Answers that arrive after sign-out are dropped.
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    const refresh = (force: boolean) => {
      bffApi.dashboard(user)
        .then((next) => { if (active) applyDashboard(next, force); })
        .catch((e: unknown) => { if (active) setLoadError(getErrorMessage(e)); });
      // The profile too: roles change, and someone who has just left is signed out.
      bffApi.me(user)
        .then((next) => {
          if (!active) return;
          if (!next.known) signOut(notActive(next));
          else setMe((prev) => (unchanged(prev, next) ? prev : next));
        })
        .catch(() => { /* the dashboard refresh reports connection problems */ });
      void refreshDirectory();
    };
    const visible = () => document.visibilityState === "visible";
    const onReturn = () => {
      if (visible()) refresh(true);
    };
    const poll = window.setInterval(() => { if (visible()) refresh(false); }, POLL_MS);
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      active = false;
      window.clearInterval(poll);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [signedIn, user, applyDashboard, signOut, refreshDirectory]);

  // The second refresh after an action. A new action restarts the wait.
  useEffect(() => {
    if (!signedIn || !followUps) return;
    let active = true;
    const timer = window.setTimeout(() => {
      bffApi.dashboard(user)
        .then((next) => { if (active) applyDashboard(next, true); })
        .catch(() => { /* the next refresh will report it */ });
      void refreshDirectory();
    }, FOLLOW_UP_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [followUps, signedIn, user, applyDashboard, refreshDirectory]);

  async function signIn(id: string) {
    setSigning(true);
    setLoginError("");
    try {
      await load(id);
      saveIdentity(id);
      setUser(id);
      setRoute({ page: "home" });
      window.scrollTo(0, 0);
    } catch (e) {
      setLoginError(getErrorMessage(e));
    } finally {
      setSigning(false);
    }
  }

  const portal = useMemo<Portal | null>(() => {
    if (!user || !me || !data) return null;
    const canNav = (page: Page) => page === "profile" || page === "home" || page === "knowledge"
      || (page === "directory" && me.role === "admin") || me.menus.includes(page)
      || ((page === "approvals" || page === "delegation") && data.approvals.length > 0);
    return {
      user, me, data, route, toast, canNav,
      go: (next: Route) => {
        setRoute(canNav(next.page) ? next : { page: "home" });
        setNavOpen(false);
        window.scrollTo(0, 0);
      },
      reloadData,
      reloadMe: async () => {
        setMe(await bffApi.me(user));
      },
    };
  }, [user, me, data, route, toast, reloadData]);

  if (!user || !portal) {
    if (user && !loginError) {
      return <div className="lc" style={{ minHeight: "100vh" }}><Loading message="Signing in…" /></div>;
    }
    return <Login onSignIn={(id) => void signIn(id)} busy={signing} error={loginError} demoLimited={demoLimited} />;
  }

  const { me: profile, canNav, go } = portal;
  const pendingCount = portal.data.approvals.length;
  const unread = portal.data.notifications.filter((n) => !n.read).length;
  const page = canNav(route.page) ? route.page : "home";
  const section = MENUS.find((item) => item.key === page)?.label ?? "Profile";
  const workspacePages: Page[] = ["home", "catalog", "knowledge", "details", "requests", "notifications", "approvals", "delegation", "audit"];
  const managementPages: Page[] = ["create", "analytics", "opa", "directory"];

  return (
    <PortalContext.Provider value={portal}>
      <div className="app">
        <aside id="main-navigation" className={`side ${navOpen ? "open" : ""}`} aria-label="Main navigation">
          <button className="side-brand" onClick={() => go({ page: "home" })} aria-label="Mishcon Self Service home">
            <Brand size={32} small />
            <span>SELF-SERVICE PORTAL</span>
          </button>
          <nav className="nav">
            <div className="sl">Workspace</div>
            {MENUS.filter((m) => workspacePages.includes(m.key) && canNav(m.key)).map((m) => (
              <button key={m.key} className={`ni ${page === m.key ? "on" : ""}`} onClick={() => go({ page: m.key })}>
                <Icon name={m.icon} /><span>{m.label}</span>
                {m.key === "approvals" && pendingCount > 0 && <span className="bd">{pendingCount}</span>}
                {m.key === "notifications" && unread > 0 && <span className="bd">{unread}</span>}
              </button>
            ))}
            {MENUS.some((m) => managementPages.includes(m.key) && canNav(m.key)) && (
              <>
                <div className="sl">Management</div>
                {MENUS.filter((m) => managementPages.includes(m.key) && canNav(m.key)).map((m) => (
                  <button key={m.key} className={`ni ${page === m.key ? "on" : ""}`} onClick={() => go({ page: m.key })}>
                    <Icon name={m.icon} /><span>{m.label}</span>
                  </button>
                ))}
              </>
            )}
          </nav>
          <div className="sf">
            <button className="av" onClick={() => go({ page: "profile" })} aria-label="Open profile">{initials(user)}</button>
            <button className="who" onClick={() => go({ page: "profile" })}>
              <b>{displayUser(user)}</b><span>{ROLE_LABEL[profile.role]}{profile.away ? " · Away" : ""}</span>
            </button>
            <button className="so" onClick={() => signOut()}>Sign out</button>
          </div>
        </aside>
        {navOpen && <div className="scrim" style={{ display: "block", position: "fixed", inset: 0, zIndex: 35 }} onClick={() => setNavOpen(false)} />}
        <div className="mainwrap">
          {demoLimited && (
            <div className="demo-limited" role="status">
              Free demo: audit and notifications are off (no Kafka). Data may reset after idle restarts.
            </div>
          )}
          <header className="top">
            <div className="top-left">
              <button className="mobile-menu" onClick={() => setNavOpen(!navOpen)} aria-label={navOpen ? "Close menu" : "Open menu"}
                aria-expanded={navOpen} aria-controls="main-navigation"><Icon name={navOpen ? "x" : "menu"} size={20} /></button>
              <span className="top-crumb">Workspace</span><span className="top-separator">/</span><strong>{section}</strong>
            </div>
            <div className="top-right">
              <span className="system-status"><i />Workspace active</span>
              {canNav("notifications") && (
                <button className="top-notifications" onClick={() => go({ page: "notifications" })} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
                  <Icon name="bell" size={18} />{unread > 0 && <span>{unread}</span>}
                </button>
              )}
              <button className="av top-avatar" onClick={() => go({ page: "profile" })} aria-label="Profile">{initials(user)}</button>
            </div>
          </header>
          <main className="main">
            {loadError && <ErrorNote message={loadError} onRetry={() => void portal.reloadData()} />}
            {page === "home" ? <HomePage />
              : page === "catalog" ? <CatalogPage />
              : page === "knowledge" ? <KnowledgePage />
              : page === "details" ? <ServiceDetailsPage />
              : page === "requests" ? <MyRequestsPage />
              : page === "notifications" ? <NotificationsPage />
              : page === "approvals" ? <ApprovalsPage />
              : page === "delegation" ? <DelegationPage />
              : page === "audit" ? <AuditPage />
              : page === "create" ? <CatalogCreationPage />
              : page === "analytics" ? <AnalyticsPage />
              : page === "opa" ? <OpaConfigPage />
              : page === "directory" ? <DirectoryPage />
              : <ProfilePage />}
          </main>
        </div>
        <div className={`toast ${toastText ? "on" : ""}`} role="status">{toastText}</div>
      </div>
    </PortalContext.Provider>
  );
}

export default App;
