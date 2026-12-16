# CookieLegal implementation status

Updated: 2026-12-17

## Implemented in repository

### API and data layer
- FastAPI service with liveness and database/Redis readiness checks.
- CORS configuration from environment.
- PostgreSQL SQLAlchemy engine and session dependency.
- Initial domain models: users, organizations, memberships and websites.
- Site configuration version model.
- Scanner data models: scans, scanned pages and findings.
- Consent receipt model with hashed receipt token and withdrawal timestamp.
- Pydantic request/response schemas for organizations and websites.
- Initial REST endpoints for development bootstrap.
- Development-only guard preventing unauthenticated resource endpoints from operating in production.
- Alembic migrations for the core schema and consent/scanner data.
- API smoke tests.

### Dashboard
- React 19 + TypeScript + Vite + Tailwind CSS foundation.
- Responsive workspace shell, navigation, overview cards and setup checklist.
- API liveness indicator.
- Empty states for modules not yet connected to backend services.

### Consent runtime
- Standalone TypeScript package.
- English and Portuguese banner copy.
- Accept all, reject optional and granular preference controls.
- Necessary purpose always enabled.
- Local consent persistence, expiry and preference reopening.
- Explicit gating for external scripts marked as inert placeholders.
- Runtime limitations documented.

### Engineering operations
- Docker Compose development stack for PostgreSQL, Redis and API.
- API container includes Alembic migrations.
- GitHub Actions workflow for API lint/tests/migrations, frontend build and consent-runtime compilation.
- Environment variable template and implementation documentation.

## Not yet implemented

- Authentication, email verification, password reset, MFA and session revocation.
- Tenant authorization on every resource operation.
- Website ownership verification workflow.
- Functional dashboard integration with authenticated API.
- Scanner worker, safe crawling and SSRF protections.
- Consent receipt API integration and retry/outbox mechanism.
- Consent configuration delivery and version invalidation in runtime.
- Document generation with reviewed jurisdiction-specific templates.
- Google Consent Mode v2, GTM, GA4 and AdSense adapters.
- Billing, plan enforcement, API keys and webhooks.
- Browser end-to-end tests, accessibility audit and security review.
- Production deployment and operational monitoring.

## Release status

Development foundation only. The repository has not yet been verified by a successful CI run in this session. Do not expose the API or consent runtime to production websites until authentication, tenant isolation, scanner isolation, consent receipt synchronisation, browser tests and legal review are complete.
