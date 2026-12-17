# CookieLegal implementation status

## Authentication foundation

The API implements registration, login, profile lookup and logout. Registration creates the organization and owner membership atomically. PostgreSQL enforces uniqueness and Redis handles authentication throttling and token revocation. Changing the password invalidates earlier sessions across devices. The organization and website routes verify membership, and only owners or administrators can register websites.

The dashboard connects sign-in, registration, sign-out, profile and password updates, organization selection and website registration to the API. The browser tests cover these flows through the production build. Tokens live in process memory, so a dashboard reload requires signing in again.

Alembic manages the schemas for users, organizations, memberships, sites, site configurations, scans, scan pages, scan findings and consent receipts. Integration tests exercise installation, downgrade and reinstallation on a disposable database. Docker Compose separates schema migrations from the API process and starts the dashboard behind its reverse proxy.

The consent runtime persists choices locally and offers hosted configurations for DNS-verified sites. The dashboard publishes policy versions and lists receipts. The API records receipt retries idempotently and preserves superseded choices. The runtime gates explicitly marked external scripts, iframes and images and keeps the necessary category active.

## Website auditing

The dashboard queues audits of verified sites and displays status, page results, findings, comparisons with the previous completed audit and manual category review. The inventory worker captures HTTP response cookie metadata and third-party resource references found in HTML. It limits each audit to eight same-host HTTPS pages on a public IPv4 address and uses a separate, time-limited capture process. The scanner suggests a category for documented GA4 cookie names and leaves other purposes unclassified pending human review. See [scanner.md](scanner.md).

## Release requirements

- Email verification, recovery, invitations, session administration and MFA.
- Dynamic browser auditing, wider network coverage and production egress isolation.
- Receipt retention procedures, concurrent-tab reconciliation, operational recovery and cross-browser testing.
- Accessibility testing across browsers, reviewed legal templates, operational monitoring and backup restoration.
- Billing and plan enforcement, third-party integrations and independent consideration of IAB TCF requirements.
