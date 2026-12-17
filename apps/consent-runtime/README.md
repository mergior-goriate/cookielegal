# CookieLegal Consent Runtime

A small browser-side consent banner and preference manager.

## Integration

Build the package with `npm ci && npm run build`, then bundle or serve `dist/index.js` from your static asset host.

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

An iframe or tracking pixel can also be represented without its `src` attribute.

    <iframe title="Optional analytics"
      data-cookielegal-src="https://analytics.example/widget"
      data-cookielegal-purpose="analytics"></iframe>

    <img alt=""
      data-cookielegal-src="https://analytics.example/pixel"
      data-cookielegal-purpose="analytics">

Supported purposes are `necessary`, `preferences`, `analytics` and `advertising`. The necessary purpose is always enabled.

## Hosted configuration and receipts

In the dashboard, register the exact website hostname, verify it using the TXT record and publish a consent configuration. The public policy endpoint matches the HTTPS origin to the verified hostname. Use a separate site record for each origin.

    import { initHostedCookieLegal } from "@cookielegal/consent-runtime";

    const cookieLegal = await initHostedCookieLegal({
      siteId: "YOUR_PUBLIC_SITE_UUID",
      apiBaseUrl: "https://api.example.com"
    });

The hosted runtime checks the latest published configuration before applying optional choices. A new version asks visitors to choose again. Subsequent choices keep the previous receipt in the dashboard and mark it withdrawn. Failed network requests retry with the same event identifier. A retry queue in localStorage survives reloads when storage is available. A permanent HTTP error dispatches `cookielegal:sync-error` and keeps the failed entry for investigation.

If the first configuration request fails, optional placeholders stay inert and initialisation reports the failure to the caller. The standalone `initCookieLegal` option keeps preferences in the browser for integrations that do not use hosted receipts.

## Current limitations

- The runtime gates marked inert external scripts, iframes and images. Omit `src`, `srcset`, `srcdoc` and other resource-loading attributes on placeholders. Withdrawal detaches iframe and image sources managed by the runtime. Scripts already executed and requests already sent cannot be undone. Reload the page and use vendor opt-out APIs where applicable.
- Inline scripts are unsupported. The website owner must mark optional resources as inert before the browser parses them.
- Persistent storage and the pending receipt queue are local to a browser profile. Simultaneous tabs can diverge. Expired receipt retention and cross-device withdrawal require additional account or operational controls.
- The runtime has no IAB TCF adapter, vendor catalogue integration or CMP registration. See the platform architecture for the proposed integration boundary.
