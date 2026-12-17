import { initCookieLegal, type ConsentChoices, type ConsentRecord, type CookieLegalConfig } from "./index.js";

interface HostedConfig {
  apiBaseUrl: string;
  siteId: string;
}

interface PublishedPolicy {
  version: number;
  policy_version: string;
  language: "en" | "pt";
  expires_days: number;
}

interface PendingReceipt {
  event_id: string;
  config_version: number;
  choices: ConsentChoices;
}

interface Outbox {
  lastSynced: string | null;
  pending: PendingReceipt[];
}

const MAX_PENDING = 256;
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function readOutbox(key: string): Outbox {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "null") as Outbox | null;
    if (stored && Array.isArray(stored.pending) &&
      (stored.lastSynced === null || UUID.test(stored.lastSynced))) {
      return {
        lastSynced: stored.lastSynced,
        pending: stored.pending.filter((item) => item && UUID.test(item.event_id) &&
          Number.isSafeInteger(item.config_version) && item.config_version > 0 &&
          item.choices?.necessary === true && typeof item.choices.preferences === "boolean" &&
          typeof item.choices.analytics === "boolean" && typeof item.choices.advertising === "boolean"
        ).slice(0, MAX_PENDING),
      };
    }
  } catch {
    // The current page can still submit consent without persistent storage.
  }
  return { lastSynced: null, pending: [] };
}

export async function initHostedCookieLegal(
  { apiBaseUrl, siteId }: HostedConfig,
): Promise<ReturnType<typeof initCookieLegal>> {
  if (!UUID.test(siteId)) throw new Error("CookieLegal requires a valid public site UUID.");
  const api = new URL(apiBaseUrl);
  if (api.protocol !== "https:" || api.username || api.password || api.search || api.hash) {
    throw new Error("CookieLegal requires an HTTPS API base URL.");
  }
  const endpoint = `${api.href.replace(/\/$/, "")}/api/v1/public/consent/${siteId}`;
  const configuration = await fetch(`${endpoint}/configuration`, {
    credentials: "omit", cache: "no-store", signal: AbortSignal.timeout(8000),
  });
  if (!configuration.ok) throw new Error("CookieLegal consent configuration is unavailable.");
  const policy = await configuration.json() as PublishedPolicy;
  if (!policy || !Number.isSafeInteger(policy.version) || policy.version < 1 ||
    !Number.isSafeInteger(policy.expires_days) || policy.expires_days < 1 || policy.expires_days > 365 ||
    typeof policy.policy_version !== "string" || !policy.policy_version ||
    !["en", "pt"].includes(policy.language)) {
    throw new Error("CookieLegal consent configuration is invalid.");
  }

  const config: CookieLegalConfig = {
    siteId,
    configVersion: policy.version,
    language: policy.language,
    expiresDays: policy.expires_days,
    storageKeyPrefix: `cookielegal_hosted_${api.origin}_`,
  };
  const runtime = initCookieLegal(config);
  const key = `cookielegal_receipts_${endpoint}`;
  const outbox = readOutbox(key);
  let pendingRequest: AbortController | undefined;
  let retry: number | undefined;
  let delay = 1000;
  let destroyed = false;

  function persist(): void {
    try { localStorage.setItem(key, JSON.stringify(outbox)); } catch { /* Retry from memory. */ }
  }

  function scheduleRetry(): void {
    if (retry !== undefined || destroyed) return;
    retry = window.setTimeout(() => {
      retry = undefined;
      void send();
    }, delay);
    delay = Math.min(delay * 2, 60_000);
  }

  function reportFailure(status: number): void {
    window.dispatchEvent(new CustomEvent("cookielegal:sync-error", { detail: { siteId, status } }));
  }

  async function send(): Promise<void> {
    if (destroyed || pendingRequest || !outbox.pending.length) return;
    if (retry !== undefined) {
      window.clearTimeout(retry);
      retry = undefined;
    }
    pendingRequest = new AbortController();
    const timeout = window.setTimeout(() => pendingRequest?.abort(), 8000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
        signal: pendingRequest.signal,
        body: JSON.stringify({ ...outbox.pending[0], previous_event_id: outbox.lastSynced }),
      });
      if (response.status === 429 || response.status >= 500) {
        scheduleRetry();
        return;
      }
      if (destroyed) return;
      if (!response.ok) {
        // Retain the failed event so later choices cannot silently erase an unsent history entry.
        reportFailure(response.status);
        return;
      }
      outbox.lastSynced = outbox.pending.shift()!.event_id;
      persist();
      delay = 1000;
    } catch {
      scheduleRetry();
      return;
    } finally {
      window.clearTimeout(timeout);
      pendingRequest = undefined;
    }
    void send();
  }

  function changed(event: Event): void {
    const record = (event as CustomEvent<ConsentRecord>).detail;
    if (record.siteId !== siteId || record.configVersion !== policy.version) return;
    if (outbox.pending.length === MAX_PENDING) {
      reportFailure(0);
      return;
    }
    outbox.pending.push({ event_id: crypto.randomUUID(), config_version: policy.version, choices: record.choices });
    persist();
    void send();
  }

  window.addEventListener("cookielegal:consent-updated", changed);
  window.addEventListener("online", send);
  void send();
  return {
    openPreferences: runtime.openPreferences,
    destroy: () => {
      destroyed = true;
      if (retry !== undefined) window.clearTimeout(retry);
      pendingRequest?.abort();
      window.removeEventListener("cookielegal:consent-updated", changed);
      window.removeEventListener("online", send);
      runtime.destroy();
    },
  };
}
