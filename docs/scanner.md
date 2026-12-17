# Website inventory audits

Register the exact hostname under Websites and verify it with a DNS TXT record. Then choose the site in Cookie scanner and start an audit. Organization owners and administrators can run audits and review findings. Members can read reports for their organization. Docker Compose starts the worker after the database migrations complete.

The worker accepts public IPv4 addresses and pins the HTTPS connection to the validated address while preserving TLS hostname verification. It stays on the verified hostname, does not follow cross-host links or redirects, and never requests the third-party URLs that it inventories. Each audit is limited to eight pages, 512 KiB per HTML body, 400 findings and 60 seconds for the capture process. A running scan that loses its worker becomes failed. These bounds apply to the initial inventory stage.

Reports show the HTTP response cookies and external scripts, images and iframes referenced in HTML. Set-Cookie evidence includes domain, path, expiration attributes, Secure, HttpOnly and SameSite where present. Cookie values and URL query strings are excluded. Discoveries start unclassified with zero automatic confidence. An owner or administrator can record a manual category. The comparison counts identities present in one audit and absent in the other, irrespective of category.

Scripts are not executed. Cookies set by JavaScript, browser storage, dynamic resource requests and runtime interaction are outside this inventory. The capture process runs without application secrets. Production deployment still requires a dedicated egress policy and validation against representative verified websites. The report is technical evidence and cannot establish the legal purpose of a cookie by itself.
