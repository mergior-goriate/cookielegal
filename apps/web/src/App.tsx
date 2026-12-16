import { useEffect, useState } from "react";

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

const apiBase = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";

function App() {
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

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="CookieLegal home">
          <span className="brand-mark">C</span>
          <span>CookieLegal</span>
        </a>
        <div className="workspace-label">WORKSPACE</div>
        <button className="workspace-switch">
          <span className="workspace-avatar">W</span>
          <span className="workspace-copy"><strong>Workspace</strong><small>Free plan</small></span>
          <span className="chevron">⌄</span>
        </button>
        <nav aria-label="Main navigation">
          {sections.map((section, index) => (
            <button
              key={section}
              className={`nav-item ${active === section ? "active" : ""}`}
              onClick={() => setActive(section)}
            >
              <span className="nav-icon" aria-hidden="true">{["⌂", "▣", "⌕", "◉", "▤", "⌘", "⚙"][index]}</span>
              {section}
              {section === "Websites" && <span className="nav-count">0</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <strong>Need a hand?</strong>
            <p>Explore the setup guide to connect your first website.</p>
            <a href="https://github.com/mergior-goriate/cookielegal" target="_blank" rel="noreferrer">Read documentation ↗</a>
          </div>
          <div className="profile-row"><span className="profile-avatar">MG</span><span><strong>Account owner</strong><small>Free workspace</small></span><span className="chevron">···</span></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs">Workspace <span>/</span> <strong>{active}</strong></div>
          <div className="topbar-actions">
            <span className={`api-status ${apiState}`}><i /> API {apiState}</span>
            <button className="icon-button" aria-label="Notifications">♧</button>
            <button className="avatar-button" aria-label="Account menu">MG</button>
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

          {active === "Overview" ? (
            <>
              <div className="stats-grid">
                <Stat label="Websites" value="0" note="No websites connected" />
                <Stat label="Cookies discovered" value="—" note="Run your first scan" />
                <Stat label="Consent records" value="—" note="Waiting for installation" />
                <Stat label="Plan usage" value="0 / 1" note="Free plan website limit" />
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
