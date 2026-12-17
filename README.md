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
- Cache and authentication controls: Redis. A scanner queue remains planned.
- Scanner design: Chromium in isolated workers (planned).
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
2. Run `docker compose --env-file .env -f infra/docker-compose.yml up --build --wait`. A one-off Alembic service applies migrations before the API starts.
3. API liveness: `http://localhost:8000/health`; dependency readiness: `http://localhost:8000/ready`.
4. API docs (development only): `http://localhost:8000/docs`.
5. Dashboard: `http://localhost:8080`. For frontend development, use `cd apps/web && npm ci && npm run dev`.
6. Build the consent runtime: `cd apps/consent-runtime && npm ci && npm run build`.

If the proxy subnet overlaps an existing Docker network, set `COOKIELEGAL_PROXY_SUBNET`, `COOKIELEGAL_PROXY_DYNAMIC_RANGE` and `COOKIELEGAL_PROXY_IP` in `.env`. Keep the range and address inside the subnet, with the address outside the dynamic range. The API only trusts forwarded client addresses from that proxy.


See [authentication and organization access](docs/authentication.md) for the API contract and [implementation status](docs/implementation-status.md) for release requirements.

## Important production gates
Public launch requires tested consent retention and withdrawal procedures, scanner isolation, account recovery, reviewed jurisdictional templates, accessibility checks, and tested backup and incident procedures.
