# CookieLegal implementation status

Updated: 2026-12-17

## Implemented in repository
- FastAPI service with liveness and dependency-readiness endpoints.
- PostgreSQL SQLAlchemy engine/session foundation.
- Initial domain models: users, organizations, memberships and websites.
- Pydantic request/response schemas for organizations and websites.
- Initial REST endpoints for development bootstrap.
- Development-only guard preventing unauthenticated resource routes from operating in production.
- Initial PostgreSQL Alembic migration.
- API smoke tests.
- Container includes the migration scripts and configuration.

## Not yet implemented
- Authentication, email verification, password reset, MFA and session revocation.
- Tenant authorization on every resource operation.
- Frontend dashboard.
- Domain ownership verification workflow.
- Consent runtime and script blocking.
- Scanner worker and SSRF-safe browser isolation.
- Consent receipt model and withdrawal endpoint.
- Document generation and reviewed jurisdiction templates.
- Billing, plan enforcement, API keys and webhooks.
- CI pipeline and production deployment.

## Important
The API is a development foundation only. Do not expose it publicly or connect it to production customer websites until authentication, tenant isolation, scanner isolation, consent enforcement and security testing are complete.
