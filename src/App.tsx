import { useCallback, useEffect, useMemo, useState } from "react";
import { bffApi } from "./bff/api";
import type { DashboardData, Profile } from "./bff/types";
import { getErrorMessage } from "./core/format";
import { clearIdentity, displayUser, initials, saveIdentity, setPeople, storedIdentity } from "./core/identity";
import { dayLabel } from "./core/format";
import { MENUS, PortalContext, ROLE_LABEL, type Page, type Portal, type Route } from "./core/portal";
import { Brand, ErrorNote, Icon, Loading } from "./core/ui";
import { AuditPage } from "./modules/audit/AuditPage";
import { CatalogPage } from "./modules/catalogue/CatalogPages";
import { CatalogCreationPage, ServiceDetailsPage } from "./modules/catalogue/ServicePages";
import { DirectoryPage } from "./modules/directory/DirectoryPage";
import { HomePage } from "./modules/home/HomePage";
import { KnowledgePage } from "./modules/knowledge/KnowledgePage";
import { NotificationsPage } from "./modules/notification/NotificationsPage";
import { AnalyticsPage, ApprovalsPage, DelegationPage, JourneysPage, MyRequestsPage } from "./modules/request/RequestPages";
import { Login, OpaConfigPage, ProfilePage } from "./shell/ShellPages";
import "./App.css";

/**
 * The portal shell: sign-in, sidebar, routing and toasts. Menus come from OPA (via the BFF's
 * /api/v1/me). Each screen lives in the module of the microservice it belongs to.
 */
function App() {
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

  // Hide the toast a few seconds after it last changed.
  useEffect(() => {
    if (!toastText) return;
    const timer = window.setTimeout(() => setToastText(""), 3600);
    return () => window.clearTimeout(timer);
  }, [toastText]);

  const load = useCallback(async (id: string) => {
    const profile = await bffApi.me(id);
    if (profile.id !== id) throw new Error("The portal returned a different identity. Sign in again.");
    // Someone whose access has ended sees only the "access ended" screen: no dashboard is loaded.
    const [dashboard, everyone] = profile.employment === "left"
      ? [null, null]
      : await Promise.all([bffApi.dashboard(id), bffApi.people(id).catch(() => null)]);
    if (everyone) setPeople(everyone);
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

  function signOut() {
    clearIdentity();
    setUser("");
    setMe(null);
    setData(null);
    setNavOpen(false);
  }

  const [, setPeopleTick] = useState(0);
  const reloadPeople = useCallback(async () => {
    if (!user) return;
    try {
      setPeople(await bffApi.people(user));
      setPeopleTick((t) => t + 1);
    } catch {
      // Keep the list we have; names fall back to ids.
    }
  }, [user]);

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
      reloadData: async () => {
        try {
          setData(await bffApi.dashboard(user));
          void reloadPeople();
          setLoadError("");
        } catch (e) {
          setLoadError(getErrorMessage(e));
        }
      },
      reloadMe: async () => {
        setMe(await bffApi.me(user));
      },
    };
  }, [user, me, data, route, toast, reloadPeople]);

  if (user && me?.employment === "left") {
    return (
      <div className="ended" role="alert">
        <Brand size={40} />
        <h1 style={{ marginTop: 24 }}>Your access has ended</h1>
        <p className="lead">{me.person?.name ?? displayUser(user)}, your leaver journey is complete{me.lastWorkingDay ? ` (last working day ${dayLabel(me.lastWorkingDay)})` : ""}. Your grants and group memberships have been removed and you can no longer raise requests.</p>
        <p className="mut">If this is a mistake, contact the People team or your manager.</p>
        <button className="btn ghost" style={{ marginTop: 18 }} onClick={signOut}>Sign out</button>
      </div>
    );
  }

  if (!user || !portal) {
    if (user && !loginError) {
      return <div className="lc" style={{ minHeight: "100vh" }}><Loading message="Signing in…" /></div>;
    }
    return <Login onSignIn={(id) => void signIn(id)} busy={signing} error={loginError} />;
  }

  const { me: profile, canNav, go } = portal;
  const pendingCount = portal.data.approvals.length;
  const unread = portal.data.notifications.filter((n) => !n.read).length;
  const page = canNav(route.page) ? route.page : "home";
  const section = MENUS.find((item) => item.key === page)?.label ?? "Profile";
  const workspacePages: Page[] = ["home", "catalog", "knowledge", "details", "requests", "notifications", "approvals", "journeys", "delegation", "audit"];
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
            <button className="so" onClick={signOut}>Sign out</button>
          </div>
        </aside>
        {navOpen && <div className="scrim" style={{ display: "block", position: "fixed", inset: 0, zIndex: 35 }} onClick={() => setNavOpen(false)} />}
        <div className="mainwrap">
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
              : page === "journeys" ? <JourneysPage />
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
