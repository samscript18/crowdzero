"use client";
import { ThemeToggle } from "./theme-provider";
import { SessionLoader } from "./session-loader";
import { BrandMark } from "./brand-mark";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { MotionConfig } from "framer-motion";
import {
  LayoutDashboard,
  Users,
  BarChart3,
  Network,
  ShieldCheck,
  Sparkles,
  BookOpen,
  Code2,
  Settings,
  Menu,
  ChevronRight,
  ChevronDown,
  UserRound,
  Search,
  Bell,
  Bookmark,
  Layers3,
  SlidersHorizontal,
  LogOut,
} from "lucide-react";
import { workspaceTitles } from "@/lib/workspace-navigation";
import type { WorkspaceDataState } from "@/lib/workspace-state";
import { safeUrl } from "@/lib/public-utils";
import { safeAccountRedirect } from "@/lib/auth-policy";
type Identity = {
  id: string;
  name: string;
  email?: string;
  image?: string;
  termsAccepted?: boolean;
  role?: "USER" | "ADMIN";
};
type WorkspaceContextValue = {
  search: string;
  previousPath: string | null;
  setSearch: (value: string) => void;
  user: Identity | null;
  identityState: "loading" | "guest" | "authenticated" | "unavailable";
  unread: number | null;
  refreshIdentity: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  setSourceState: (state: WorkspaceDataState) => void;
};
const Context = createContext<WorkspaceContextValue | null>(null);
export function useWorkspace() {
  const context = useContext(Context);
  if (!context) throw Error("Workspace layout is required");
  return context;
}
const analytics = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "traders", label: "Traders", icon: Users },
  { id: "consensus", label: "Market views", icon: BarChart3 },
  { id: "exposure", label: "Shared risks", icon: Network },
  { id: "proof", label: "Past results", icon: ShieldCheck },
  { id: "reports", label: "Market reports", icon: Sparkles },
  { id: "methodology", label: "Methodology", icon: BookOpen },
];
const personal = [
  { id: "following", label: "Following", icon: Users },
  { id: "watchlist", label: "Watchlists", icon: Layers3 },
  { id: "my-exposure", label: "My shared risks", icon: Network },
  { id: "saved", label: "Saved Reports", icon: Bookmark },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "alerts", label: "Alert Preferences", icon: SlidersHorizontal },
];
export function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname(),
    query = useSearchParams();
  const isAdministration =
    pathname === "/admin" || pathname.startsWith("/admin/");
  const page = isAdministration
    ? "administration"
    : pathname.split("/")[2] || "overview";
  const [mobile, setMobile] = useState(false),
    [search, setSearch] = useState(""),
    [user, setUser] = useState<Identity | null>(null),
    [identityState, setIdentityState] =
      useState<WorkspaceContextValue["identityState"]>("loading"),
    [unread, setUnread] = useState<number | null>(null),
    [sourceState, setSourceState] = useState<WorkspaceDataState | null>(null),
    [signingOut, setSigningOut] = useState(false),
    [accountError, setAccountError] = useState("");
  const accountMenu = useRef<HTMLDetailsElement>(null);
  const lastPath = useRef<string | null>(null);
  const [previousPath, setPreviousPath] = useState<string | null>(null);
  const currentPath = pathname + (query.size ? "?" + query.toString() : "");
  useEffect(() => {
    if (lastPath.current && lastPath.current !== currentPath)
      setPreviousPath(lastPath.current);
    lastPath.current = currentPath;
  }, [currentPath]);
  async function refreshNotifications() {
    try {
      const r = await fetch("/api/user/notifications", { cache: "no-store" });
      if (!r.ok) {
        setUnread(null);
        return;
      }
      const data = await r.json();
      setUnread(typeof data.unread === "number" ? data.unread : null);
    } catch {
      setUnread(null);
    }
  }
  async function refreshIdentity() {
    try {
      const r = await fetch("/api/user/profile", { cache: "no-store" });
      if (r.status === 401) {
        setUser(null);
        setUnread(null);
        setIdentityState("guest");
        return;
      }
      if (!r.ok) throw Error();
      const profile = await r.json();
      setUser(profile);
      setIdentityState("authenticated");
      await refreshNotifications();
    } catch {
      setUser(null);
      setIdentityState("unavailable");
      setUnread(null);
    }
  }
  useEffect(() => {
    void refreshIdentity();
  }, []);
  useEffect(() => {
    if (identityState !== "authenticated") return;
    const timer = setInterval(() => void refreshNotifications(), 60000);
    return () => clearInterval(timer);
  }, [identityState]);
  useEffect(() => {
    setMobile(false);
    setSearch("");
    if (accountMenu.current) accountMenu.current.open = false;
  }, [pathname]);
  useEffect(() => {
    function close(event: Event) {
      if (event.type === "keydown" && (event as KeyboardEvent).key !== "Escape")
        return;
      const target = event.target;
      if (
        event.type === "pointerdown" &&
        target instanceof Node &&
        accountMenu.current?.contains(target)
      )
        return;
      if (accountMenu.current?.open) {
        accountMenu.current.open = false;
        if (event.type === "keydown")
          accountMenu.current.querySelector("summary")?.focus();
      }
      if (event.type === "keydown") setMobile(false);
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const destination = safeAccountRedirect(
    pathname + (query.size ? "?" + query.toString() : ""),
  );
  const login = "/login?next=" + encodeURIComponent(destination),
    signup = "/signup?next=" + encodeURIComponent(destination);
  const sourceLabel = !sourceState
    ? "Data status"
    : sourceState.kind === "restricted"
      ? "Access restricted"
      : sourceState.kind === "unavailable"
        ? "Unavailable"
        : sourceState.kind === "pending"
          ? "Awaiting update"
          : "Data available";
  async function signout() {
    setSigningOut(true);
    setAccountError("");
    try {
      const r = await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!r.ok) throw Error();
      window.location.assign("/login");
    } catch {
      setAccountError("Unable to sign out. Please retry.");
      setSigningOut(false);
    }
  }
  const initials =
    user?.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "You";
  return (
    <Context.Provider
      value={{
        search,
        previousPath,
        setSearch,
        user,
        identityState,
        unread,
        refreshIdentity,
        refreshNotifications,
        setSourceState,
      }}
    >
      <MotionConfig reducedMotion="user">
        <div className="app workspace-app">
          <button
            className={`mobile-overlay ${mobile ? "show" : ""}`}
            aria-label="Close menu"
            onClick={() => setMobile(false)}
          />
          <aside className={`sidebar ${mobile ? "open" : ""}`}>
            <Link className="brand" href="/dashboard">
              <BrandMark />
              CROWDZERO
            </Link>
            <div className="workspace-label">MARKET OVERVIEW</div>
            <nav className="nav" aria-label="Main navigation">
              {analytics.map((n) => (
                <Link
                  key={n.id}
                  href={
                    n.id === "overview" ? "/dashboard" : "/dashboard/" + n.id
                  }
                  className={page === n.id ? "active" : ""}
                  aria-current={page === n.id ? "page" : undefined}
                >
                  <n.icon size={16} />
                  <span>{n.label}</span>
                  {n.id === "proof" && <b className="mini">OPEN</b>}
                </Link>
              ))}
            </nav>
            <div className="workspace-label personal-nav-label">
              YOUR WORKSPACE
            </div>
            <nav className="nav" aria-label="Personal Workspace">
              {personal.map((n) => (
                <Link
                  key={n.id}
                  href={"/dashboard/" + n.id}
                  className={page === n.id ? "active" : ""}
                  aria-current={page === n.id ? "page" : undefined}
                >
                  <n.icon size={16} />
                  <span>{n.label}</span>
                  {n.id === "notifications" && user && unread !== null && (
                    <b
                      className="mini"
                      aria-label={`${unread} unread notifications`}
                    >
                      {unread}
                    </b>
                  )}
                </Link>
              ))}
            </nav>
            <div className="sidebar-bottom">
              <nav className="nav" aria-label="Tools">
                <Link
                  className={page === "integrations" ? "active" : ""}
                  href="/dashboard/integrations"
                >
                  <Code2 size={16} />
                  <span>Developer tools</span>
                </Link>
                <Link
                  className={
                    ["settings", "account"].includes(page) ? "active" : ""
                  }
                  href="/dashboard/settings"
                >
                  <Settings size={16} />
                  <span>Account settings</span>
                </Link>
                {user?.role === "ADMIN" && (
                  <Link
                    className={page === "source-status" ? "active" : ""}
                    href="/dashboard/source-status"
                  >
                    <ShieldCheck size={16} />
                    <span>Data status</span>
                  </Link>
                )}
                {user?.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    className={isAdministration ? "active" : ""}
                    aria-current={isAdministration ? "page" : undefined}
                  >
                    <ShieldCheck size={16} />
                    <span>Administration</span>
                  </Link>
                )}
              </nav>
              <div className="data-source">
                <small>INTELLIGENCE POWERED BY</small>
                <strong>
                  <span
                    className={`dot ${sourceState?.measured ? "" : "off"}`}
                  />
                  Centaur <span className="badge neutral">API V2</span>
                </strong>
              </div>
              <p className="sidebar-note">
                Independent analysis.
                <br />
                Evidence you can inspect.
              </p>
              {user && identityState === "authenticated" && (
                <button
                  className="sidebar-logout"
                  onClick={signout}
                  disabled={signingOut}
                >
                  <LogOut size={16} aria-hidden="true" />
                  <span>{signingOut ? "Logging out…" : "Log out"}</span>
                </button>
              )}
            </div>
          </aside>
          <div className="main">
            <header className="topbar">
              <button
                className="mobile-toggle"
                aria-label="Open navigation"
                onClick={() => setMobile(true)}
              >
                <Menu size={20} />
              </button>
              <div className="breadcrumbs">
                <span>Workspace</span>
                <ChevronRight size={10} />
                <b>
                  {isAdministration
                    ? "Administration"
                    : workspaceTitles[page] || "Workspace"}
                </b>
              </div>
              <div className="topbar-right">
                <ThemeToggle />
                <div className="search">
                  <Search size={13} />
                  <input
                    aria-label="Search workspace"
                    placeholder="Search traders or assets…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <span className="kbd">⌕</span>
                </div>
                {user?.role === "ADMIN" && (
                  <Link
                    className={`workspace-source-label source-pill ${sourceState?.measured ? "source-ready" : "source-idle"}`}
                    href="/dashboard/source-status"
                  >
                    <span
                      className={`dot ${sourceState?.measured ? "" : "off"}`}
                    />
                    {sourceLabel}
                  </Link>
                )}
                {user && identityState === "authenticated" ? (
                  <>
                    <Link
                      className="notification-control"
                      href="/dashboard/notifications"
                      aria-label={`Notifications, ${unread === null ? "unread count unavailable" : unread + " unread"}`}
                    >
                      <Bell size={16} />
                      {unread !== null && unread > 0 && (
                        <span className="notification-count" aria-hidden="true">
                          {unread > 99 ? "99+" : unread}
                        </span>
                      )}
                    </Link>
                    <details className="account-dropdown" ref={accountMenu}>
                      <summary
                        className="account-trigger"
                        aria-label={`Account menu for ${user.name}`}
                      >
                        <span className="avatar-self">
                          {user.image && safeUrl(user.image) ? (
                            <img src={safeUrl(user.image)!} alt="" />
                          ) : (
                            initials
                          )}
                        </span>
                        <span className="account-identity">
                          <strong>{user.name}</strong>
                          <small>Personal workspace</small>
                        </span>
                        <ChevronDown
                          className="account-chevron"
                          size={14}
                          aria-hidden="true"
                        />
                      </summary>
                      <div className="account-menu">
                        <strong>{user.name}</strong>
                        <span className="small muted">{user.email}</span>
                        <Link href="/dashboard/settings">
                          <UserRound size={16} aria-hidden="true" /> Account
                          settings
                        </Link>
                        <Link href="/dashboard/notifications">
                          <Bell size={16} aria-hidden="true" />
                          Notifications
                          {unread === null ? "" : ` (${unread} unread)`}
                        </Link>
                        <button
                          className="account-signout"
                          onClick={signout}
                          disabled={signingOut}
                        >
                          <LogOut size={16} aria-hidden="true" />
                          {signingOut ? "Signing out…" : "Sign out"}
                        </button>
                      </div>
                    </details>
                  </>
                ) : identityState === "loading" ? (
                  <SessionLoader inline title="Checking session" />
                ) : identityState === "unavailable" ? (
                  <button
                    className="button small"
                    onClick={() => void refreshIdentity()}
                  >
                    Retry account connection
                  </button>
                ) : (
                  <div className="guest-account-controls">
                    <Link className="button small" href={login}>
                      Login
                    </Link>
                    <Link className="button primary small" href={signup}>
                      Sign Up
                    </Link>
                  </div>
                )}
              </div>
            </header>
            <main className="content" id="workspace-content">
              {accountError && (
                <p className="status-strip error" role="alert">
                  {accountError}
                </p>
              )}
              {children}
              <footer className="footer">
                <span>
                  © {new Date().getFullYear()} CROWDZERO · Built on evidence.
                </span>
                <span>
                  A posted trade is not proof of a completed trade.{" "}
                  <Link href="/dashboard/methodology">
                    How to read the data
                  </Link>
                </span>
              </footer>
            </main>
          </div>
        </div>
      </MotionConfig>
    </Context.Provider>
  );
}
