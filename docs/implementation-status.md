# CookieLegal implementation status

## Authentication foundation

The API implements registration, login, profile lookup and logout. Registration creates the organization and owner membership atomically. PostgreSQL enforces uniqueness and Redis handles authentication throttling and token revocation. The organization and website routes verify membership, and only owners or administrators can register websites.

The dashboard connects sign-in, registration, sign-out, organization selection and website registration to the API. The browser tests cover these flows through the production build. Tokens live in process memory, so a dashboard reload requires signing in again.

Alembic manages the schemas for users, organizations, memberships, sites, site configurations, scans, scan pages, scan findings and consent receipts. Integration tests exercise installation, downgrade and reinstallation on a disposable database. Docker Compose separates schema migrations from the API process and starts the dashboard behind its reverse proxy.

The consent runtime persists choices locally and offers hosted configurations for DNS-verified sites. The dashboard publishes policy versions and lists receipts. The API records receipt retries idempotently and preserves superseded choices. The runtime gates explicitly marked external scripts, iframes and images and keeps the necessary category active.

## Release requirements

- Email verification, recovery, password updates, invitations, session administration and MFA.
- Scanner worker with isolated browser execution and controlled egress.
- Receipt retention procedures, concurrent-tab reconciliation, operational recovery and cross-browser testing.
- Accessibility testing across browsers, reviewed legal templates, operational monitoring and backup restoration.
- Billing and plan enforcement, third-party integrations and independent consideration of IAB TCF requirements.
