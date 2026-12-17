import { useEffect, useState } from "react";
import { request, type Session, type Site } from "./account";

type Scan = { id: string; status: string; created_at: string };
type Category = "necessary" | "preferences" | "analytics" | "advertising" | "unclassified";
type Finding = {
  id: string; name: string; domain: string | null; page_url: string; category: Category;
  confidence: number;
  evidence_json: { type: string; source: string; max_age?: string; expires?: string; classification_source?: string };
};
type Report = Scan & {
  pages: { url: string; status_code: number | null }[];
  findings: Finding[];
};
const categories: Category[] = ["unclassified", "necessary", "preferences", "analytics", "advertising"];

export function ScannerPanel({ organizationId, session, sites }: {
  organizationId: string; session: Session; sites: Site[] | null;
}) {
  const [selected, setSelected] = useState("");
  const verifiedSites = sites?.filter((site) => site.is_verified) ?? [];
  const site = verifiedSites.find((item) => item.id === selected) ?? verifiedSites[0];
  if (!sites) return <section className="panel" role="status">Loading websites…</section>;
  if (!site) return <section className="panel"><h2>Verify a website</h2><p>Verify a domain in Websites to start an audit.</p></section>;
  const path = `/organizations/${organizationId}/sites/${site.id}/scans`;
  return <section className="panel websites-panel">
    <label>Website <select value={site.id} onChange={(event) => setSelected(event.target.value)}>
      {verifiedSites.map((item) => <option value={item.id} key={item.id}>{item.canonical_domain}</option>)}
    </select></label>
    <ScanResults path={path} key={path} session={session} />
  </section>;
}

function ScanResults({ path, session }: { path: string; session: Session }) {
  const [scans, setScans] = useState<Scan[]>();
  const [selected, setSelected] = useState("");
  const [report, setReport] = useState<Report>();
  const [previous, setPrevious] = useState<Report>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const active = scans?.find((scan) => scan.id === selected) ?? scans?.[0];
  const compare = scans?.find((scan) => scan.status === "completed" && scan.id !== active?.id &&
    scan.created_at < (active?.created_at ?? ""));
  const currentScanId = active?.id;
  const currentStatus = active?.status;
  const previousId = compare?.id;
  const inProgress = scans?.some((scan) => scan.status === "queued" || scan.status === "running");

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function load() {
      try {
        const data = await request<Scan[]>(path, { session, signal: controller.signal });
        if (controller.signal.aborted) return;
        setScans(data);
        if (data.some((scan) => scan.status === "queued" || scan.status === "running")) {
          timer = window.setTimeout(load, 3000);
        }
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Audit history is unavailable.");
      }
    }
    void load();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [path, session, refresh]);

  useEffect(() => {
    if (!currentScanId || currentStatus !== "completed") return;
    const controller = new AbortController();
    request<Report>(`${path}/${currentScanId}`, { session, signal: controller.signal }).then(setReport)
      .catch((cause) => { if (!controller.signal.aborted) setError(cause.message); });
    if (previousId) request<Report>(`${path}/${previousId}`, { session, signal: controller.signal }).then(setPrevious)
      .catch((cause) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, [currentScanId, currentStatus, previousId, path, session]);

  async function start() {
    setBusy(true);
    setError("");
    try {
      const scan = await request<Scan>(path, { session, method: "POST" });
      setSelected(scan.id);
      setScans((items) => [scan, ...(items ?? [])]);
      setRefresh((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The audit could not be started.");
    } finally {
      setBusy(false);
    }
  }

  async function classify(finding: Finding, category: string) {
    setBusy(true);
    setError("");
    try {
      const reviewed = await request<Finding>(`${path}/${currentScanId}/findings/${finding.id}`, {
        session, method: "PATCH", body: { category },
      });
      setReport((current) => current && { ...current, findings: current.findings.map((item) =>
        item.id === reviewed.id ? reviewed : item,
      ) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The classification was not saved.");
    } finally {
      setBusy(false);
    }
  }

  const latestReport = report?.id === currentScanId ? report : undefined;
  const previousReport = previous?.id === previousId ? previous : undefined;
  const names = (report: Report) => new Set(report.findings.map((item) =>
    JSON.stringify([item.evidence_json.type, item.domain, item.name]),
  ));
  const oldNames = previousReport && names(previousReport);
  const newNames = latestReport && names(latestReport);

  return <>
    <h2>Cookie and tracker audits</h2>
    <button className="primary-button" onClick={start} disabled={busy || inProgress}>Start audit</button>
    {error && <p className="dashboard-alert" role="alert">{error}</p>}
    {scans?.length === 0 && <p>No audits for this website.</p>}
    {active && <label>Audit <select value={active.id} onChange={(event) => setSelected(event.target.value)}>
      {scans?.map((scan) => <option value={scan.id} key={scan.id}>
        {new Date(scan.created_at).toLocaleString()} · {scan.status}
      </option>)}
    </select></label>}
    {currentStatus === "failed" && <p>The scan failed. Check that the site responds over public HTTPS.</p>}
    {currentStatus && currentStatus !== "failed" && !latestReport && <p role="status">Audit {currentStatus}.</p>}
    {latestReport && <>
      <p>{latestReport.pages.length} pages · {latestReport.findings.length} findings</p>
      {oldNames && newNames && <p>Since the previous completed audit, {
        [...newNames].filter((name) => !oldNames.has(name)).length
      } technologies appeared and {[...oldNames].filter((name) => !newNames.has(name)).length} disappeared.</p>}
      <details><summary>Crawled pages</summary><ul>{latestReport.pages.map((page) =>
        <li key={page.url}>{page.url} · HTTP {page.status_code}</li>)}</ul></details>
      <ul>{latestReport.findings.map((finding) => <li key={finding.id}>
        <strong>{finding.name}</strong> <span>{finding.domain} · {finding.evidence_json.type}</span>
        <small>{finding.evidence_json.max_age ? `Max-Age ${finding.evidence_json.max_age}s`
          : finding.evidence_json.expires || (finding.evidence_json.type === "cookie" ? "Session or unspecified expiry" : "")}</small>
        <small>{finding.evidence_json.classification_source === "manual" ? "Manually reviewed"
          : finding.confidence > 0 ? `Suggested category · confidence score ${finding.confidence.toFixed(2)}` : "Purpose unverified"}</small>
        <small>Page {finding.page_url}</small>
        <label>Category <select value={finding.category} disabled={busy} onChange={(event) => classify(finding, event.target.value)}>
          {categories.map((category) => <option key={category}>{category}</option>)}
        </select></label>
      </li>)}</ul>
    </>}
  </>;
}
