import { type FormEvent, useEffect, useState } from "react";
import { AccountForm, AccountSettings, ApiError, apiBase, request, type Organization, type Session, type Site, type User } from "./account";

import { ConsentPanel, DomainVerification } from "./consent";
import { ScannerPanel } from "./scanner";

type ApiState = "checking" | "online" | "offline";
type Section = "Overview" | "Websites" | "Cookie scanner" | "Consent manager" | "Documents" | "Integrations" | "Settings";

const sections: Section[] = [
  "Overview",
  "Websites",
  "Cookie scanner",
  "Consent manager",
  "Documents",
  "Integrations",
  "Settings",
];

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const token = session?.access_token;
  const expiresIn = session?.expires_in;

  useEffect(() => {
    if (!token || !expiresIn) return;
    const timer = window.setTimeout(() => setSession(null), expiresIn * 1000);
    return () => window.clearTimeout(timer);
  }, [token, expiresIn]);

  if (!session) return <AccountForm onSession={setSession} />;
  return <Dashboard session={session} onSignOut={() => setSession(null)} onProfile={(user) => {
    setSession((current) => current ? { ...current, user } : null);
  }} />;
}

function Dashboard({ session, onSignOut, onProfile }: {
  session: Session;
  onSignOut: () => void;
  onProfile: (user: User) => void;
}) {
  const [active, setActive] = useState<Section>("Overview");
  const [apiState, setApiState] = useState<ApiState>("checking");

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiBase}/health`, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("API unavailable");
        return response.json();
      })
      .then(() => setApiState("online"))
      .catch(() => {
        if (!controller.signal.aborted) setApiState("offline");
      });
    return () => controller.abort();
  }, []);

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [sites, setSites] = useState<Site[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    request<Organization[]>("/organizations", { session, signal: controller.signal })
      .then((data) => {
        setOrganizations(data);
        setOrganizationId(data[0]?.id ?? "");
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [session]);

  useEffect(() => {
    if (!organizationId) return;
    const controller = new AbortController();
    request<Site[]>(`/organizations/${organizationId}/sites`, { session, signal: controller.signal })
      .then(setSites)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause.message);
      });
    return () => controller.abort();
  }, [organizationId, session]);

  async function addSite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const site = await request<Site>(`/organizations/${organizationId}/sites`, {
        session,
        body: { name: fields.get("name"), domain: fields.get("domain") },
      });
      setSites((current) => [...(current ?? []), site]);
      form.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The website could not be added.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await request<void>("/auth/logout", { session, method: "POST" });
      onSignOut();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onSignOut();
      else setError("Sign-out could not be confirmed. Try again shortly.");
    } finally {
      setBusy(false);
    }
  }

  const organization = organizations.find((item) => item.id === organizationId);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="CookieLegal home">
          <span className="brand-mark">C</span>
          <span>CookieLegal</span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <label className="workspace-switch">
          <span className="workspace-avatar" aria-hidden="true">W</span>
          <select aria-label="Workspace" value={organizationId} disabled={busy || loading}
            onChange={(event) => {
              setSites(null);
              setError("");
              setOrganizationId(event.target.value);
            }}>
            {!organizations.length && <option value="">{loading ? "Loading…" : "No workspaces"}</option>}
            {organizations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <nav aria-label="Main navigation">
          {sections.map((section, index) => (
            <button
              key={section}
              className={`nav-item ${active === section ? "active" : ""}`}
              onClick={() => setActive(section)}
            >
              <span className="nav-icon" aria-hidden="true">{["⌂", "▣", "⌕", "◉", "▤", "⌘", "⚙"][index]}</span>
              {section}
              {section === "Websites" && sites && <span className="nav-count">{sites.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <strong>Need a hand?</strong>
            <p>Explore the setup guide to connect your first website.</p>
            <a href="https://github.com/mergior-goriate/cookielegal" target="_blank" rel="noreferrer">Read documentation ↗</a>
          </div>
          <div className="profile-row"><span className="profile-avatar">{session.user.email.slice(0, 2).toUpperCase()}</span><span><strong>{session.user.display_name ?? session.user.email}</strong><small>{organization?.plan_code ?? "Account"}</small></span></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">Workspace <span>/</span> <strong>{active}</strong></div>
          <div className="topbar-actions">
            <span className={`api-status ${apiState}`}><i /> API {apiState}</span>
            <button className="secondary-button" onClick={signOut} disabled={busy}>Sign out</button>
          </div>
        </header>

        <div className="page-content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">COOKIELEGAL WORKSPACE</div>
              <h1>{active === "Overview" ? "Good morning" : active}</h1>
              <p>{active === "Overview" ? "Manage consent and privacy operations across your websites." : sectionDescription(active)}</p>
            </div>
            <button className="primary-button" onClick={() => setActive("Websites")}>＋ Add website</button>
          </div>

          {error && <p className="dashboard-alert" role="alert">{error}</p>}
          {active === "Overview" ? (
            <>
              <div className="stats-grid">
                <Stat label="Websites" value={sites ? String(sites.length) : "—"} note="Registered domains" />
                <Stat label="Cookies discovered" value="—" note="Run your first scan" />
                <Stat label="Consent records" value="—" note="Waiting for installation" />
                <Stat label="Plan" value={organization?.plan_code ?? "—"} note="Current workspace" />
              </div>
              <section className="panel setup-panel">
                <div className="panel-heading"><div><span className="eyebrow">GETTING STARTED</span><h2>Set up CookieLegal</h2><p>Complete these steps to prepare your first website.</p></div><span className="progress-label">0 of 4 complete</span></div>
                <div className="progress-track"><span /></div>
                <div className="setup-list">
                  <SetupStep number="01" title="Add and verify your website" description="Register your domain and prove ownership." action="Add website" onClick={() => setActive("Websites")} />
                  <SetupStep number="02" title="Scan for cookies and trackers" description="Discover cookies, local storage and third-party requests." action="Scanner" onClick={() => setActive("Cookie scanner")} />
                  <SetupStep number="03" title="Configure your consent banner" description="Choose purposes, languages and banner appearance." action="Configure" onClick={() => setActive("Consent manager")} />
                  <SetupStep number="04" title="Publish your privacy documents" description="Generate documents from your confirmed processing details." action="Documents" onClick={() => setActive("Documents")} />
                </div>
              </section>
              <div className="bottom-grid">
                <section className="panel"><div className="panel-heading"><div><h2>Recent activity</h2><p>Latest events in your workspace.</p></div></div><div className="empty-inline"><span>◷</span><p>No activity yet. Your workspace events will appear here.</p></div></section>
                <section className="panel plan-panel"><span className="plan-icon">✦</span><h2>Start with the free plan</h2><p>Connect one website and explore the essential consent management tools.</p><button className="secondary-button" onClick={() => setActive("Settings")}>View plan details</button></section>
              </div>
            </>
          ) : active === "Websites" ? (
            <section className="panel websites-panel">
              <h2>Registered websites</h2>
              {sites === null && organizationId && !error && <p role="status">Loading websites…</p>}
              {sites?.length === 0 && <p>No domains registered in this workspace.</p>}
              {!!sites?.length && <ul>{sites.map((site) => <li key={site.id}>
                <strong>{site.name}</strong> <span>{site.canonical_domain}</span>
                <small>{site.is_verified ? "Verified" : "Verification pending"}</small>
                {!site.is_verified && <DomainVerification key={site.id} session={session}
                  path={`/organizations/${organizationId}/sites/${site.id}`}
                  onVerified={(verified) => setSites((current) => current?.map((item) => item.id === verified.id ? verified : item) ?? null)}
                />}
              </li>)}</ul>}
              {organizationId && <form className="account-form" onSubmit={addSite}>
                <label>Website name <input name="name" minLength={2} maxLength={160} required /></label>
                <label>Domain <input name="domain" placeholder="example.com" maxLength={253} required /></label>
                <button className="primary-button" disabled={busy || sites === null}>Add website</button>
              </form>}
            </section>
          ) : active === "Consent manager" ? (
            <ConsentPanel organizationId={organizationId} session={session} sites={sites} />
          ) : active === "Cookie scanner" ? (
            <ScannerPanel organizationId={organizationId} session={session} sites={sites} />
          ) : active === "Settings" ? (
            <AccountSettings session={session} onProfile={onProfile} onPasswordChanged={onSignOut} />
          ) : (
            <section className="panel section-placeholder">
              <div className="placeholder-icon">{sections.indexOf(active) + 1}</div>
              <h2>{active} is being built</h2>
              <p>{sectionDescription(active)}</p>
              <span className="coming-soon">FOUNDATION STAGE</span>
            </section>
          )}
          <footer>CookieLegal <span>·</span> Privacy operations, made understandable. <span className="footer-right">v0.2.1 · Development</span></footer>
        </div>
      </main>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return <section className="stat-card"><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-note">{note}</div></section>;
}

function SetupStep({ number, title, description, action, onClick }: { number: string; title: string; description: string; action: string; onClick: () => void }) {
  return <div className="setup-step"><span className="step-number">{number}</span><div className="step-copy"><strong>{title}</strong><p>{description}</p></div><button className="step-action" onClick={onClick}>{action} →</button></div>;
}

function sectionDescription(section: Section) {
  const descriptions: Record<Section, string> = {
    Overview: "Your CookieLegal workspace overview.",
    Websites: "Register domains, verify ownership and manage website configurations.",
    "Cookie scanner": "Discover cookies, browser storage and third-party technologies.",
    "Consent manager": "Configure consent purposes, banner design and visitor preferences.",
    Documents: "Create privacy and cookie documents from verified processing information.",
    Integrations: "Connect analytics, tag management and advertising services.",
    Settings: "Manage workspace members, subscription and security settings.",
  };
  return descriptions[section];
}

export default App;
