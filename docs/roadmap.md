# Roadmap de desenvolvimento

## Fase 0 — Fundação (iniciada)
- Estrutura do projecto, API FastAPI, configuração por ambiente e health check.
- Documentação de arquitectura, segurança, governação jurídica e roadmap.

## Fase 1 — MVP de engenharia
- PostgreSQL, SQLAlchemy, Alembic e modelos tenant-aware.
- Autenticação, organizações, memberships e websites.
- Domínio verificado e configuração versionada.
- CI, testes, lint e type checking.

## Fase 2 — Consent runtime
- Banner acessível e centro de preferências.
- API pública de consentimento e retirada.
- Bloqueio preventivo com adaptadores de scripts.
- Testes reais em browsers.

## Fase 3 — Scanner
- Worker Playwright isolado.
- Descoberta de cookies/storage/requests.
- Mitigação SSRF e classificação com evidências.
- Inventário e agendamento.

## Fase 4 — Documentos e integrações
- Questionário factual, templates revistos e exportação.
- Google Consent Mode v2, GTM e documentação GA4/AdSense.

## Fase 5 — SaaS comercial
- Billing, planos, quotas, portal do cliente, API e webhooks.
- Observabilidade, backups, hardening e auditoria externa.

## Fase 6 — Lançamento global
- Localização, acessibilidade, termos, DPA, subprocessadores.
- Revisão jurídica por mercado e testes de carga/segurança.
