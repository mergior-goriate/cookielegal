# CookieLegal implementation status

## Authentication foundation

The API implements registration, login, profile lookup and logout. Registration creates the organization and owner membership atomically. PostgreSQL enforces uniqueness and Redis handles authentication throttling and token revocation. The organization and website routes verify membership, and only owners or administrators can register websites.

The dashboard connects sign-in, registration, sign-out, organization selection and website registration to the API. The browser tests cover these flows through the production build. Tokens live in process memory, so a dashboard reload requires signing in again.

Alembic manages the schemas for users, organizations, memberships, sites, site configurations, scans, scan pages, scan findings and consent receipts. Integration tests exercise installation, downgrade and reinstallation on a disposable database. Docker Compose separates schema migrations from the API process and starts the dashboard behind its reverse proxy.

The consent runtime persists choices locally. It gates explicitly marked external scripts, iframes and images and keeps the necessary category active. Its package and automated tests run independently of the dashboard.

## Release requirements

- Email verification, recovery, password updates, invitations, session administration and MFA.
- Domain verification and scanner worker with isolated browser execution and controlled egress.
- Published consent configuration, synchronisation, receipt history and retention procedures.
- Accessibility testing across browsers, reviewed legal templates, operational monitoring and backup restoration.
- Billing and plan enforcement, third-party integrations and independent consideration of IAB TCF requirements.
