export type Purpose = "necessary" | "preferences" | "analytics" | "advertising";
type OptionalPurpose = Exclude<Purpose, "necessary">;

export interface ConsentChoices {
  necessary: true;
  preferences: boolean;
  analytics: boolean;
  advertising: boolean;
}

export interface ConsentRecord {
  version: 1;
  siteId: string;
  choices: ConsentChoices;
  configVersion?: number;
  updatedAt: string;
  expiresAt: string;
}

export interface CookieLegalConfig {
  siteId: string;
  language?: "en" | "pt";
  expiresDays?: number;
  storageKeyPrefix?: string;
  configVersion?: number;
}

const OPTIONAL: OptionalPurpose[] = ["preferences", "analytics", "advertising"];
const WORDS = {
  en: {
    title: "Your privacy choices",
    body: "We use essential storage to make this website work. With your permission, we also use optional technologies to improve the experience and understand site usage.",
    accept: "Accept all", reject: "Reject optional", customise: "Customise",
    save: "Save my choices", back: "Back", necessary: "Strictly necessary",
    preferences: "Preferences", analytics: "Analytics", advertising: "Advertising",
    always: "Always on", settings: "Cookie settings",
    details: "Choose which optional purposes you allow. You can change your choices at any time."
  },
  pt: {
    title: "As suas escolhas de privacidade",
    body: "Utilizamos armazenamento essencial para o funcionamento deste website. Com a sua autorização, também podemos utilizar tecnologias opcionais para melhorar a experiência e compreender a utilização do website.",
    accept: "Aceitar todos", reject: "Rejeitar opcionais", customise: "Personalizar",
    save: "Guardar escolhas", back: "Voltar", necessary: "Estritamente necessários",
    preferences: "Preferências", analytics: "Estatísticas", advertising: "Publicidade",
    always: "Sempre activos", settings: "Definições de cookies",
    details: "Escolha as finalidades opcionais que autoriza. Pode alterar as suas escolhas a qualquer momento."
  }
} as const;

const CSS = [
  "#cookielegal-root{font:14px/1.5 system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;color:#182230}",
  "#cookielegal-root *{box-sizing:border-box}",
  ".cl-banner{position:fixed;z-index:2147483000;left:20px;bottom:20px;width:min(430px,calc(100vw - 40px));background:#fff;border:1px solid #dfe4eb;border-radius:14px;box-shadow:0 16px 55px rgba(18,32,54,.2);padding:22px}",
  ".cl-title{font-size:17px;font-weight:700;margin:0 0 8px;color:#17243a}",
  ".cl-description{font-size:12px;line-height:1.6;color:#657286;margin:0 0 17px}",
  ".cl-actions{display:flex;flex-wrap:wrap;gap:8px}",
  ".cl-button{border:1px solid #d7dee8;border-radius:7px;padding:9px 12px;background:#fff;color:#27364a;font-size:12px;font-weight:650;cursor:pointer}",
  ".cl-button:focus-visible,.cl-toggle input:focus-visible{outline:3px solid #8bb7ff;outline-offset:2px}",
  ".cl-button-primary{background:#2456a6;border-color:#2456a6;color:#fff}",
  ".cl-modal-backdrop{position:fixed;inset:0;z-index:2147483001;background:rgba(15,23,42,.48);display:grid;place-items:center;padding:18px}",
  ".cl-modal{width:min(520px,100%);max-height:90vh;overflow:auto;background:#fff;border-radius:14px;padding:23px;box-shadow:0 18px 60px rgba(0,0,0,.25)}",
  ".cl-modal h2{font-size:18px;margin:0 0 7px}.cl-modal>p{font-size:12px;line-height:1.6;color:#657286;margin:0 0 16px}",
  ".cl-purpose{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:13px 0;border-top:1px solid #edf0f4}",
  ".cl-purpose strong{display:block;font-size:12px}.cl-purpose small{display:block;color:#8792a2;font-size:10px;margin-top:3px}",
  ".cl-toggle{display:flex;align-items:center;gap:7px;font-size:10px;color:#687587;white-space:nowrap}.cl-toggle input{width:17px;height:17px;accent-color:#2456a6}",
  ".cl-modal-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}",
  ".cl-settings{position:fixed;z-index:2147482999;right:16px;bottom:16px;border:1px solid #d7dee8;border-radius:999px;background:#fff;color:#344257;padding:8px 12px;font:11px system-ui;box-shadow:0 3px 14px rgba(18,32,54,.12);cursor:pointer}",
  "@media(max-width:520px){.cl-banner{left:10px;bottom:10px;width:calc(100vw - 20px);padding:18px}.cl-actions .cl-button{flex:1}.cl-modal{padding:19px}}"
].join("\n");

export function initCookieLegal(config: CookieLegalConfig): { openPreferences: () => void; destroy: () => void } {
  if (!config.siteId.trim()) throw new Error("CookieLegal requires a non-empty siteId.");
  const language = config.language ?? (navigator.language.toLowerCase().startsWith("pt") ? "pt" : "en");
  const words = WORDS[language];
  const key = (config.storageKeyPrefix ?? "cookielegal_consent_") + config.siteId;
  const expiryDays = config.expiresDays ?? 180;
  if (!Number.isSafeInteger(expiryDays) || expiryDays < 1 || expiryDays > 3650) {
    throw new RangeError("CookieLegal expiresDays must be an integer between 1 and 3650.");
  }
  let consent = readRecord(key, config.siteId, config.configVersion);
  let banner: HTMLElement | null = null;
  let modal: HTMLElement | null = null;
  let observer: MutationObserver | undefined;
  const loadedScripts = new Set<string>();
  const root = document.createElement("div");
  root.id = "cookielegal-root";
  document.body.append(root);
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);

  function isAllowed(purpose: Purpose): boolean {
    if (purpose === "necessary") return true;
    return Boolean(consent && Date.parse(consent.expiresAt) > Date.now() && consent.choices[purpose]);
  }

  function loadPermittedResources(): void {
    const placeholders = document.querySelectorAll<HTMLElement>(
      'script[type="text/plain"][data-cookielegal-src][data-cookielegal-purpose], ' +
      'iframe[data-cookielegal-src][data-cookielegal-purpose], img[data-cookielegal-src][data-cookielegal-purpose]'
    );
    placeholders.forEach((placeholder) => {
      const purpose = placeholder.dataset.cookielegalPurpose;
      const source = placeholder.dataset.cookielegalSrc;
      if (!source || !purpose || !isPurpose(purpose)) return;
      if (placeholder instanceof HTMLScriptElement && placeholder.dataset.cookielegalProcessed) return;

      if (!isAllowed(purpose)) {
        if (placeholder.dataset.cookielegalActivated) {
          placeholder.removeAttribute("src");
          delete placeholder.dataset.cookielegalActivated;
        }
        return;
      }
      try {
        const url = new URL(source, document.baseURI);
        const localHttp = url.protocol === "http:" && url.origin === location.origin &&
          ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
        if ((url.protocol !== "https:" && !localHttp) || url.username || url.password) return;

        if (placeholder instanceof HTMLScriptElement) {
          if (loadedScripts.has(url.href)) return;
          const script = document.createElement("script");
          script.src = url.href;
          script.async = true;
          for (const name of ["integrity", "crossorigin", "referrerpolicy"]) {
            const value = placeholder.getAttribute(name);
            if (value !== null) script.setAttribute(name, value);
          }
          if (placeholder.nonce) script.nonce = placeholder.nonce;
          script.dataset.cookielegalLoaded = "true";
          loadedScripts.add(url.href);
          placeholder.dataset.cookielegalProcessed = "true";
          placeholder.after(script);
        } else if (!placeholder.hasAttribute("src")) {
          placeholder.dataset.cookielegalActivated = "true";
          placeholder.setAttribute("src", url.href);
        }
      } catch {
        // Invalid or unsafe URLs remain inert.
      }
    });
  }

  function settingsButton(): void {
    if (root.querySelector(".cl-settings")) return;
    const button = makeButton(words.settings, "cl-settings", openPreferences);
    root.append(button);
  }

  function closeLayers(): void {
    banner?.remove();
    modal?.remove();
    banner = null;
    modal = null;
  }

  function save(choices: ConsentChoices): void {
    const now = new Date();
    consent = {
      version: 1,
      siteId: config.siteId,
      configVersion: config.configVersion,
      choices: {
        necessary: true,
        preferences: choices.preferences,
        analytics: choices.analytics,
        advertising: choices.advertising
      },
      updatedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + expiryDays * 86400000).toISOString()
    };
    try {
      localStorage.setItem(key, JSON.stringify(consent));
    } catch {
      // Consent remains active for this page session if browser storage is unavailable.
    }
    closeLayers();
    settingsButton();
    root.querySelector<HTMLButtonElement>(".cl-settings")?.focus();
    loadPermittedResources();
    window.dispatchEvent(new CustomEvent("cookielegal:consent-updated", { detail: consent }));
  }

  function showBanner(): void {
    if (banner) return;
    banner = document.createElement("section");
    banner.className = "cl-banner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-labelledby", "cl-banner-title");
    const heading = document.createElement("h2");
    heading.className = "cl-title";
    heading.id = "cl-banner-title";
    heading.textContent = words.title;
    const description = document.createElement("p");
    description.className = "cl-description";
    description.textContent = words.body;
    const actions = document.createElement("div");
    actions.className = "cl-actions";
    actions.append(
      makeButton(words.accept, "cl-button cl-button-primary", () => save(allChoices(true))),
      makeButton(words.reject, "cl-button", () => save(allChoices(false))),
      makeButton(words.customise, "cl-button", openPreferences)
    );
    banner.append(heading, description, actions);
    root.append(banner);
  }

  function openPreferences(): void {
    const previousFocus = document.activeElement;
    closeLayers();
    modal = document.createElement("div");
    modal.className = "cl-modal-backdrop";
    const panel = document.createElement("section");
    panel.className = "cl-modal";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "cl-preferences-title");
    const heading = document.createElement("h2");
    heading.id = "cl-preferences-title";
    heading.textContent = words.title;
    const description = document.createElement("p");
    description.textContent = words.details;
    panel.append(heading, description);

    const current = consent && Date.parse(consent.expiresAt) > Date.now()
      ? consent.choices : allChoices(false);
    const inputs = new Map<OptionalPurpose, HTMLInputElement>();
    const labels: Record<Purpose, string> = {
      necessary: words.necessary,
      preferences: words.preferences,
      analytics: words.analytics,
      advertising: words.advertising
    };

    (["necessary", ...OPTIONAL] as Purpose[]).forEach((purpose) => {
      const row = document.createElement("div");
      row.className = "cl-purpose";
      const copy = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = labels[purpose];
      copy.append(name);
      const control = document.createElement("label");
      control.className = "cl-toggle";
      if (purpose === "necessary") {
        const locked = document.createElement("span");
        locked.textContent = words.always;
        control.append(locked);
      } else {
        const input = document.createElement("input");
        input.type = "checkbox";
        input.checked = current[purpose];
        input.setAttribute("aria-label", labels[purpose]);
        inputs.set(purpose, input);
        control.append(input);
      }
      row.append(copy, control);
      panel.append(row);
    });

    function dismiss(): void {
      modal?.remove();
      modal = null;
      if (!consent) showBanner();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      } else {
        root.querySelector<HTMLButtonElement>("button")?.focus();
      }
    }

    const actions = document.createElement("div");
    actions.className = "cl-modal-actions";
    actions.append(
      makeButton(words.back, "cl-button", dismiss),
      makeButton(words.save, "cl-button cl-button-primary", () => save({
        necessary: true,
        preferences: inputs.get("preferences")?.checked ?? false,
        analytics: inputs.get("analytics")?.checked ?? false,
        advertising: inputs.get("advertising")?.checked ?? false
      }))
    );
    panel.append(actions);
    modal.append(panel);
    modal.addEventListener("click", (event) => {
      if (event.target === modal) dismiss();
    });
    panel.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dismiss();
      } else if (event.key === "Tab") {
        const controls = panel.querySelectorAll<HTMLElement>("button, input");
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });
    root.append(modal);
    (panel.querySelector("input") ?? panel.querySelector("button"))?.focus();
  }

  if (consent) {
    settingsButton();
  } else {
    showBanner();
  }

  loadPermittedResources();

  observer = new MutationObserver((mutations) => {
    if (mutations.some((mutation) => mutation.addedNodes.length > 0)) {
      loadPermittedResources();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  return {
    openPreferences,
    destroy: () => {
      observer?.disconnect();
      root.remove();
      style.remove();
    }
  };

  function makeButton(label: string, className: string, action: () => void): HTMLButtonElement {
    const element = document.createElement("button");
    element.type = "button";
    element.className = className;
    element.textContent = label;
    element.addEventListener("click", action);
    return element;
  }
}

function allChoices(value: boolean): ConsentChoices {
  return { necessary: true, preferences: value, analytics: value, advertising: value };
}

function isPurpose(value: string): value is Purpose {
  return value === "necessary" || OPTIONAL.includes(value as OptionalPurpose);
}

function readRecord(key: string, siteId: string, configVersion?: number): ConsentRecord | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConsentRecord | null;
    if (!parsed || parsed.version !== 1 || parsed.siteId !== siteId || parsed.configVersion !== configVersion ||
      typeof parsed.updatedAt !== "string" || typeof parsed.expiresAt !== "string") return null;
    const updatedAt = Date.parse(parsed.updatedAt);
    const expiresAt = Date.parse(parsed.expiresAt);
    if (!Number.isFinite(updatedAt) || !Number.isFinite(expiresAt) ||
      expiresAt <= Date.now() || expiresAt <= updatedAt) return null;
    if (!parsed.choices || typeof parsed.choices.preferences !== "boolean" ||
      typeof parsed.choices.analytics !== "boolean" ||
      typeof parsed.choices.advertising !== "boolean") return null;
    return {
      ...parsed,
      choices: {
        necessary: true,
        preferences: parsed.choices.preferences,
        analytics: parsed.choices.analytics,
        advertising: parsed.choices.advertising
      }
    };
  } catch {
    return null;
  }
}

export { initHostedCookieLegal } from "./hosted.js";
