# CookieLegal Consent Runtime

A small browser-side consent banner and preference manager.

## Integration

Build the package with `npm install && npm run build`, then bundle or serve `dist/index.js` from your static asset host.

    import { initCookieLegal } from "@cookielegal/consent-runtime";

    const cookieLegal = initCookieLegal({
      siteId: "YOUR_PUBLIC_SITE_ID",
      language: "en",
      expiresDays: 180
    });

    document.querySelector("#cookie-settings")?.addEventListener("click", () => {
      cookieLegal.openPreferences();
    });

Mark third-party scripts as inert placeholders. The browser will not execute `type="text/plain"` scripts. The runtime loads them only after the selected purpose is granted:

    <script
      type="text/plain"
      data-cookielegal-src="https://analytics.example/script.js"
      data-cookielegal-purpose="analytics">
    </script>

Supported purposes: `preferences`, `analytics`, `advertising`. Necessary technologies remain active.

## Current limitations

- Consent is stored in localStorage only. Server-side consent receipts, remote withdrawal propagation and configuration-version invalidation are not connected yet.
- Only external scripts explicitly marked with `data-cookielegal-src` are gated; arbitrary scripts already executed by a website cannot be retroactively neutralised.
- Inline scripts are intentionally unsupported.
- This is not an IAB TCF implementation and does not claim certification.
- The website owner must ensure every optional tag is correctly categorised and inert before the browser parses it.

Do not install on production sites until browser integration tests, CSP compatibility, keyboard/screen-reader checks and server-side receipt integration are completed.
