import { useCallback, useEffect, useMemo, useState } from "react";
import { bffApi } from "./bff/api";
import type { DashboardData, Profile } from "./bff/types";
import { getErrorMessage } from "./core/format";
import { clearIdentity, displayUser, initials, saveIdentity, storedIdentity, titleOf } from "./core/identity";
import { MENUS, PortalContext, ROLE_LABEL, type Page, type Portal, type Route } from "./core/portal";
import { Brand, ErrorNote, Icon, Loading } from "./core/ui";
import { AuditPage } from "./modules/audit/AuditPage";
import { CatalogPage } from "./modules/catalogue/CatalogPages";
import { CatalogCreationPage, ServiceDetailsPage } from "./modules/catalogue/ServicePages";
import { NotificationsPage } from "./modules/notification/NotificationsPage";
import { AnalyticsPage, ApprovalsPage, DelegationPage, MyRequestsPage } from "./modules/request/RequestPages";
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
  const [route, setRoute] = useState<Route>({ page: "catalog" });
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
    const [profile, dashboard] = await Promise.all([bffApi.me(id), bffApi.dashboard(id)]);
    if (profile.id !== id) throw new Error("The portal returned a different identity. Sign in again.");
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
      setRoute({ page: "catalog" });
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

  const portal = useMemo<Portal | null>(() => {
    if (!user || !me || !data) return null;
    const canNav = (page: Page) => page === "profile" || me.menus.includes(page)
      || ((page === "approvals" || page === "delegation") && data.approvals.length > 0);
    return {
      user, me, data, route, toast, canNav,
      go: (next: Route) => {
        setRoute(canNav(next.page) ? next : { page: "catalog" });
        setNavOpen(false);
        window.scrollTo(0, 0);
      },
      reloadData: async () => {
        try {
          setData(await bffApi.dashboard(user));
          setLoadError("");
        } catch (e) {
          setLoadError(getErrorMessage(e));
        }
      },
      reloadMe: async () => {
        setMe(await bffApi.me(user));
      },
    };
  }, [user, me, data, route, toast]);

  if (!user || !portal) {
    if (user && !loginError) {
      return <div className="lc" style={{ minHeight: "100vh" }}><Loading message="Signing in…" /></div>;
    }
    return <Login onSignIn={(id) => void signIn(id)} busy={signing} error={loginError} />;
  }

  const { me: profile, canNav, go } = portal;
  const pendingCount = portal.data.approvals.length;
  const unread = portal.data.notifications.filter((n) => !n.read).length;
  const page = canNav(route.page) ? route.page : "catalog";

  return (
    <PortalContext.Provider value={portal}>
      <div className="app">
        <aside className={`side ${navOpen ? "open" : ""}`} aria-label="Main navigation">
          <div className="sh" onClick={() => go({ page: "profile" })}>
            <b>{displayUser(user)}</b><span>{titleOf(user)}</span>
          </div>
          <div className="sl">Self Service Portal</div>
          <nav className="nav">
            {MENUS.filter((m) => canNav(m.key)).map((m) => (
              <button key={m.key} className={`ni ${page === m.key ? "on" : ""}`} onClick={() => go({ page: m.key })}>
                <Icon name={m.icon} /><span>{m.label}</span>
                {m.key === "approvals" && pendingCount > 0 && <span className="bd">{pendingCount}</span>}
                {m.key === "notifications" && unread > 0 && <span className="bd">{unread}</span>}
              </button>
            ))}
          </nav>
          <div className="sf">
            <div className="av">{initials(user)}</div>
            <div className="who" onClick={() => go({ page: "profile" })}>
              <b>{displayUser(user)}</b><span>{ROLE_LABEL[profile.role]}{profile.away ? " · Away" : ""}</span>
            </div>
            <button className="so" onClick={signOut}>Sign out</button>
          </div>
        </aside>
        {navOpen && <div className="scrim" style={{ display: "block", position: "fixed", inset: 0, zIndex: 35 }} onClick={() => setNavOpen(false)} />}
        <div className="mainwrap">
          <header className="top">
            <button onClick={() => setNavOpen(!navOpen)} aria-label="Open menu" style={{ color: "#fff" }}><Icon name="menu" size={24} /></button>
            <Brand size={28} small />
            <button className="av" onClick={() => go({ page: "profile" })} aria-label="Profile">{initials(user)}</button>
          </header>
          <main className="main">
            {loadError && <ErrorNote message={loadError} onRetry={() => void portal.reloadData()} />}
            {page === "catalog" ? <CatalogPage />
              : page === "details" ? <ServiceDetailsPage />
              : page === "requests" ? <MyRequestsPage />
              : page === "notifications" ? <NotificationsPage />
              : page === "approvals" ? <ApprovalsPage />
              : page === "delegation" ? <DelegationPage />
              : page === "audit" ? <AuditPage />
              : page === "create" ? <CatalogCreationPage />
              : page === "analytics" ? <AnalyticsPage />
              : page === "opa" ? <OpaConfigPage />
              : <ProfilePage />}
          </main>
        </div>
        <div className={`toast ${toastText ? "on" : ""}`} role="status">{toastText}</div>
      </div>
    </PortalContext.Provider>
  );
}

export default App;
