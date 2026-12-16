# CookieLegal

Global freemium SaaS for website cookie discovery, consent management and privacy-document generation.

> Status: initial engineering foundation. This scaffold is not yet a production-ready CMP and must not be represented as legal certification.

## Product principles
- Reject non-essential cookies as easily as accepting them.
- No non-essential storage or tracking before valid consent where consent is required.
- Record consent purpose, policy/configuration version, timestamp and withdrawal.
- Keep generated legal text traceable to user-provided facts and jurisdiction-specific templates.
- Minimise personal data and define retention periods.
- Never claim that a website is legally compliant merely because it uses CookieLegal.

## Stack
- API: Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic.
- Database: PostgreSQL 16+.
- Jobs/cache: Redis + Celery (scanner and scheduled rescans).
- Scanner: Playwright Chromium in isolated workers.
- Web dashboard: React, TypeScript, Vite, Tailwind.
- Consent runtime: small framework-agnostic TypeScript package, built separately.
- Deployment: Docker Compose for development; Coolify-compatible containers for deployment.

## Repository layout
```text
apps/
  api/                 FastAPI application and PostgreSQL models
  web/                 React + TypeScript dashboard shell
  consent-runtime/     Browser consent banner and external script gate
  scanner-worker/      Isolated Playwright worker (planned)
docs/
  architecture.md
  security-and-privacy.md
  legal-content-governance.md
  roadmap.md
infra/
  docker-compose.yml
```

## Local development
1. Copy `.env.example` to `.env` and replace every placeholder, especially passwords and `SECRET_KEY`.
2. Run `docker compose -f infra/docker-compose.yml up --build`. The local API container applies Alembic migrations before starting.
3. API liveness: `http://localhost:8000/health`; dependency readiness: `http://localhost:8000/ready`.
4. API docs (development only): `http://localhost:8000/docs`.
5. Start the dashboard separately: `cd apps/web && npm install && npm run dev`.
6. Build the consent runtime: `cd apps/consent-runtime && npm install && npm run build`.

The initial organization/site endpoints are development-only and deliberately return HTTP 503 in production until authentication and tenant authorization are implemented. The consent runtime is an integration prototype; do not deploy it to production until server-side receipt sync and browser security tests are complete.

## Important production gates
Before public launch: implement authentication and tenant isolation; migrations; consent runtime blocking tests; scanner SSRF protections and sandboxing; encryption and retention controls; legal review of templates; accessibility and browser tests; backups and incident procedures.
