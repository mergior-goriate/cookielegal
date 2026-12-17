import { type FormEvent, useEffect, useState } from "react";
import { request, type Session, type Site } from "./account";

type Challenge = { name: string; value: string };
type Receipt = {
  id: string;
  config_version: number;
  purposes_json: Record<string, boolean>;
  created_at: string;
  withdrawn_at: string | null;
};

export function DomainVerification({ path, session, onVerified }: {
  path: string;
  session: Session;
  onVerified: (site: Site) => void;
}) {
  const [challenge, setChallenge] = useState<Challenge>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function verify(action: "domain-challenge" | "verify") {
    setBusy(true);
    setError("");
    try {
      if (action === "domain-challenge") {
        setChallenge(await request<Challenge>(`${path}/domain-challenge`, { session, method: "POST" }));
      } else {
        onVerified(await request<Site>(`${path}/verify`, { session, method: "POST" }));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The domain could not be verified.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="verification">
    {!challenge ? <button className="secondary-button" disabled={busy} onClick={() => verify("domain-challenge")}>Get DNS record</button> :
      <div>
        <p>Add this TXT record with your domain provider.</p>
        <dl><dt>Name</dt><dd><code>{challenge.name}</code></dd>
          <dt>Value</dt><dd><code>{challenge.value}</code></dd></dl>
        <button className="secondary-button" disabled={busy} onClick={() => verify("verify")}>Verify domain</button>
      </div>}
    {error && <p className="dashboard-alert" role="alert">{error}</p>}
  </div>;
}

export function ConsentPanel({ organizationId, session, sites }: {
  organizationId: string;
  session: Session;
  sites: Site[] | null;
}) {
  const verifiedSites = sites?.filter((site) => site.is_verified) ?? [];
  const [selected, setSelected] = useState("");
  const site = verifiedSites.find((item) => item.id === selected) ?? verifiedSites[0];

  if (!sites) return <section className="panel" role="status">Loading websites…</section>;
  if (!site) return <section className="panel"><h2>Verify a website</h2><p>Verify a domain in Websites to publish a consent policy.</p></section>;
  const path = `/organizations/${organizationId}/sites/${site.id}`;
  return <section className="panel websites-panel">
    <label>Website <select value={site.id} onChange={(event) => setSelected(event.target.value)}>
      {verifiedSites.map((item) => <option value={item.id} key={item.id}>{item.canonical_domain}</option>)}
    </select></label>
    <ConsentConfiguration key={path} path={path} site={site} session={session} />
  </section>;
}

function ConsentConfiguration({ path, site, session }: { path: string; site: Site; session: Session }) {
  const [receipts, setReceipts] = useState<Receipt[]>();
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [published, setPublished] = useState<number>();

  useEffect(() => {
    const controller = new AbortController();
    request<Receipt[]>(`${path}/consent-receipts?offset=${offset}`, { session, signal: controller.signal })
      .then(setReceipts)
      .catch((cause) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [path, session, offset]);

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const config = await request<{ version: number }>(`${path}/consent-configurations`, {
        session,
        body: {
          policy_version: fields.get("policy_version"),
          language: fields.get("language"),
          expires_days: Number(fields.get("expires_days")),
        },
      });
      setPublished(config.version);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The policy could not be published.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <h2>Publish a consent configuration</h2>
    <p>Runtime site ID <code>{site.id}</code></p>
    <form onSubmit={publish} className="account-form">
      <label>Policy version <input name="policy_version" maxLength={64} pattern="[a-zA-Z0-9._\x2d]+" required /></label>
      <label>Banner language <select name="language"><option value="en">English</option><option value="pt">Português</option></select></label>
      <label>Consent expires after (days) <input name="expires_days" type="number" min={1} max={365} defaultValue={180} required /></label>
      <button className="primary-button" disabled={busy}>Publish configuration</button>
    </form>
    {published && <p role="status">Configuration {published} published.</p>}
    {error && <p className="dashboard-alert" role="alert">{error}</p>}
    <h2>Consent history</h2>
    {receipts === undefined && !error && <p role="status">Loading consent history…</p>}
    {receipts?.length === 0 && <p>No receipts on this page.</p>}
    {!!receipts?.length && <ul>{receipts.map((receipt) => <li key={receipt.id}>
      <time dateTime={receipt.created_at}>{new Date(receipt.created_at).toLocaleString()}</time>
      <span>Configuration {receipt.config_version}</span>
      <span>{Object.entries(receipt.purposes_json).filter(([, granted]) => granted).map(([key]) => key).join(", ")}</span>
      {receipt.withdrawn_at && <small>Withdrawn {new Date(receipt.withdrawn_at).toLocaleString()}</small>}
    </li>)}</ul>}
    <div className="topbar-actions">
      <button className="secondary-button" disabled={offset === 0} onClick={() => { setReceipts(undefined); setOffset(offset - 50); }}>Previous</button>
      <button className="secondary-button" disabled={receipts?.length !== 50} onClick={() => { setReceipts(undefined); setOffset(offset + 50); }}>Next</button>
    </div>
  </>;
}
