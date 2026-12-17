import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { JSDOM } from "jsdom";
import { initCookieLegal, initHostedCookieLegal } from "../dist/index.js";

const key = "cookielegal_consent_demo";
const globalNames = [
  "document", "window", "navigator", "location", "localStorage", "MutationObserver",
  "CustomEvent", "HTMLScriptElement", "HTMLElement", "fetch",
];
let dom;
let descriptors;

function setup(html = "", storedRecord) {
  dom = new JSDOM(html, { url: "https://example.com/" });
  descriptors = globalNames.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  for (const name of globalNames) {
    if (name !== "fetch") Object.defineProperty(globalThis, name, { configurable: true, value: dom.window[name] });
  }
  if (storedRecord !== undefined) localStorage.setItem(key, JSON.stringify(storedRecord));
  return initCookieLegal({ siteId: "demo", language: "en" });
}

afterEach(() => {
  if (!dom) return;
  dom.window.close();
  for (const [index, name] of globalNames.entries()) {
    if (descriptors[index]) Object.defineProperty(globalThis, name, descriptors[index]);
    else delete globalThis[name];
  }
  dom = undefined;
});

function click(label) {
  const button = [...document.querySelectorAll("button")].find((item) => item.textContent === label);
  assert.ok(button, label);
  button.click();
}

function storedChoices() {
  return JSON.parse(localStorage.getItem(key)).choices;
}

test("optional resources start inert and accepting applies the choices", () => {
  const runtime = setup(`
    <script type="text/plain" data-cookielegal-src="/required.js" data-cookielegal-purpose="necessary"></script>
    <script type="text/plain" data-cookielegal-src="/analytics.js" data-cookielegal-purpose="analytics"></script>
    <iframe data-cookielegal-src="/ads" data-cookielegal-purpose="advertising"></iframe>
    <img data-cookielegal-src="/pixel" data-cookielegal-purpose="advertising">`);
  assert.ok(document.querySelector(".cl-banner"));
  assert.equal(document.querySelectorAll("script[src]").length, 1);
  assert.equal(document.querySelector("iframe").hasAttribute("src"), false);
  click("Accept all");
  assert.deepEqual(storedChoices(), {
    necessary: true, preferences: true, analytics: true, advertising: true,
  });
  assert.equal(document.querySelectorAll("script[src]").length, 2);
  assert.ok(document.querySelector("iframe[src]"));
  assert.ok(document.querySelector("img[src]"));
  runtime.openPreferences();
  document.querySelector('input[aria-label="Advertising"]').click();
  click("Save my choices");
  assert.equal(storedChoices().advertising, false);
  assert.equal(document.querySelector("iframe").hasAttribute("src"), false);
  assert.equal(document.querySelector("img").hasAttribute("src"), false);
  runtime.destroy();
});

test("rejection is persisted and preferences can be reopened and recovered", () => {
  let runtime = setup();
  click("Reject optional");
  assert.deepEqual(storedChoices(), {
    necessary: true, preferences: false, analytics: false, advertising: false,
  });
  runtime.destroy();
  runtime = initCookieLegal({ siteId: "demo", language: "en" });
  assert.equal(document.querySelector(".cl-banner"), null);
  click("Cookie settings");
  assert.equal(document.querySelectorAll('input[type="checkbox"]').length, 3);
  document.querySelector('input[aria-label="Analytics"]').click();
  click("Save my choices");
  assert.equal(storedChoices().analytics, true);
  assert.equal(storedChoices().necessary, true);
  runtime.destroy();
});

test("an invalid stored date cannot authorise optional scripts", () => {
  const runtime = setup(`
    <script type="text/plain" data-cookielegal-src="/analytics.js" data-cookielegal-purpose="analytics"></script>
  `, {
    version: 1,
    siteId: "demo",
    updatedAt: new Date().toISOString(),
    expiresAt: "invalid",
    choices: { necessary: false, preferences: true, analytics: true, advertising: true },
  });
  assert.ok(document.querySelector(".cl-banner"));
  assert.equal(document.querySelector("script[src]"), null);
  runtime.destroy();
});

test("consent remains active in memory when persistent storage fails", () => {
  const runtime = setup(`
    <script type="text/plain" data-cookielegal-src="/analytics.js" data-cookielegal-purpose="analytics"></script>
  `);
  dom.window.Storage.prototype.setItem = () => { throw new Error("Storage unavailable"); };
  click("Accept all");
  assert.ok(document.querySelector("script[src]"));
  assert.equal(localStorage.getItem(key), null);
  runtime.destroy();
});


test("the preferences dialog traps tab focus and restores focus on Escape", () => {
  const runtime = setup();
  click("Reject optional");
  const settings = document.activeElement;
  click("Cookie settings");
  const dialog = document.querySelector(".cl-modal");
  const first = dialog.querySelector("input");
  const last = dialog.querySelector(".cl-button-primary");
  assert.equal(document.activeElement, first);
  first.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true }));
  assert.equal(document.activeElement, last);
  last.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(document.querySelector(".cl-modal"), null);
  assert.equal(document.activeElement, settings);
  runtime.destroy();
});


test("hosted consent retries a failed receipt with the same identifier", async () => {
  const standalone = setup();
  standalone.destroy();
  const siteId = "cf15f456-25a1-463c-ae57-ecc72a278bc0";
  const submissions = [];
  globalThis.fetch = async (url, options) => {
    if (url.endsWith("/configuration")) {
      return Response.json({ version: 1, policy_version: "2026.12", language: "en", expires_days: 180 });
    }
    submissions.push(JSON.parse(options.body));
    if (submissions.length === 1) throw new Error("Offline");
    return new Response(null, { status: 204 });
  };
  const hosted = await initHostedCookieLegal({ apiBaseUrl: "https://api.example.com", siteId });
  click("Reject optional");
  await new Promise((resolve) => setImmediate(resolve));
  window.dispatchEvent(new window.Event("online"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(submissions.length, 2);
  assert.deepEqual(submissions[0], submissions[1]);
  assert.equal(submissions[0].choices.necessary, true);
  hosted.openPreferences();
  document.querySelector('input[aria-label="Analytics"]').click();
  click("Save my choices");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(submissions[2].previous_event_id, submissions[0].event_id);
  assert.equal(submissions[2].choices.analytics, true);
  hosted.destroy();
});
