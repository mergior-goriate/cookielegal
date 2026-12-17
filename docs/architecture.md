# CookieLegal — Especificação técnica

## 1. Objectivo e âmbito

Construir uma plataforma SaaS global, freemium e multi-tenant para:
1. descobrir cookies e tecnologias de armazenamento num website;
2. classificar descobertas com evidência e grau de confiança;
3. gerir preferências de consentimento por finalidade;
4. impedir a execução de tecnologias não essenciais antes do consentimento, quando exigido;
5. registar, consultar e retirar consentimentos;
6. gerar documentos informativos a partir de dados reais fornecidos pelo responsável pelo website;
7. fornecer integrações, API, auditoria e relatórios.

CookieLegal é uma ferramenta técnica. Não substitui aconselhamento jurídico nem garante conformidade automática.

## 2. Utilizadores e papéis

- Visitor: interage com o banner e centro de preferências.
- Owner: administra organização, domínios, plano e facturação.
- Admin: configura websites, políticas, scanners e integrações.
- Analyst: consulta inventários e relatórios sem alterar configurações.
- Support: acesso interno temporário, justificado, auditado e limitado.

Todas as entidades de negócio pertencem a uma organização (`tenant_id`). A autorização deve validar tenant e papel em cada operação; nunca confiar num `tenant_id` enviado pelo cliente.

## 3. Módulos

### 3.1 Identidade e multi-tenancy
- Registo, verificação de email, login, recuperação de conta e MFA opcional/obrigatório para administradores.
- Sessões seguras em cookies HttpOnly, Secure, SameSite; rotação e revogação.
- Organizações, membros, convites e RBAC.
- Isolamento tenant-aware em queries e testes negativos de acesso cruzado.
- Limites por plano aplicados no servidor.

### 3.2 Websites e configuração
- Domínios verificados por DNS TXT ou ficheiro HTTP.
- Ambientes separados (produção, staging).
- Configuração versionada: finalidades, fornecedores, categorias, idiomas, regiões, aparência e regras de bloqueio.
- Publicação imutável de versões; rollback explícito.
- Widget servido por CDN com identificador público não secreto.

### 3.3 Cookie Scanner
- Rescan manual e agendado.
- Crawling limitado a páginas autorizadas e ao domínio verificado.
- Playwright Chromium num worker isolado, sem credenciais do utilizador.
- Captura de cookies, localStorage, sessionStorage, IndexedDB, requests, scripts e headers relevantes.
- Cada descoberta guarda URL, timestamp, nome, domínio, path, duração, flags, origem, evidência e versão do scanner.
- Classificação sugerida por regras + catálogo de fornecedores; operador confirma ou corrige.
- Estado: unknown, necessary, preferences, analytics, advertising, unclassified.
- Scanner não consegue provar sozinho a finalidade de cada tecnologia; incerteza deve ser explícita.

### 3.4 Consent Management Platform
- Banner com acções de destaque equivalente: “Aceitar tudo”, “Rejeitar opcionais” e “Personalizar”.
- Categorias configuráveis; estritamente necessários sempre activos e não apresentados como opção desligável.
- Granularidade por finalidade e, quando aplicável, fornecedor.
- Nenhum script/cookie não essencial é carregado antes do consentimento aplicável.
- Retirada tão simples quanto a concessão; link persistente para reabrir preferências.
- Consentimento não pré-seleccionado, não condicionado e não obtido por silêncio.
- Consentimento renovado quando muda materialmente a configuração, finalidade ou política.
- Geolocalização/região apenas para seleccionar regras aplicáveis, sem inferir consentimento.
- Consent receipts com versão de configuração, finalidades aceites, idioma, data, origem e identificador pseudónimo.
- Não guardar IP completo por defeito; se necessário por fundamento documentado, aplicar minimização e retenção curta.

#### Fronteira de integração regulamentar

O runtime usa categorias técnicas e recibos versionados. Uma política por jurisdição deve declarar os mecanismos de escolha que o sítio adopta. No RGPD, o artigo 7.º exige que o responsável consiga demonstrar o consentimento quando esta é a base usada e que a retirada seja tão fácil como a concessão. Para o armazenamento no terminal, consultar o artigo 5.º, n.º 3, da Directiva ePrivacy na sua versão alterada e a respectiva transposição. Na Califórnia, sinais de preferência de exclusão devem ter um tratamento próprio, independente da escolha do banner. [RGPD, artigo 7.º](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng/) · [Directiva 2009/136/CE](https://eur-lex.europa.eu/eli/dir/2009/136/oj/eng) · [CalPrivacy](https://www.cppa.ca.gov/regulations/)

Um eventual adaptador IAB TCF deve manter versões da Global Vendor List, finalidades, fornecedores e bases legais separadas das categorias internas. O adaptador será responsável por validar a escolha, codificar e descodificar a TC String e implementar a API CMP. Introduzir testes de interoperabilidade antes de publicar. A participação no TCF exige registo como CMP no IAB Europe. [Requisitos do IAB Europe para CMPs](https://iabeurope.eu/tcf-for-cmps/)

### 3.5 Documentos
- Geradores separados: Política de Cookies, Política de Privacidade, aviso de consentimento e lista de fornecedores.
- Questionário factual: entidade responsável, contactos, finalidades, bases legais, transferências, retenção, direitos, fornecedores e tecnologias.
- Templates versionados por idioma e jurisdição, revistos por profissional qualificado.
- Saída HTML, Markdown e PDF; histórico de versões e data de revisão.
- Cada afirmação deve derivar de resposta do cliente ou bloco jurídico aprovado. Nunca inventar práticas de tratamento.
- Avisos para campos em falta e afirmações não verificadas.

### 3.6 Integrações
- Google Consent Mode v2: mapear consentimento para `ad_storage`, `analytics_storage`, `ad_user_data`, `ad_personalization`, `functionality_storage`, `personalization_storage`, `security_storage`.
- GTM: instruções de instalação e modo de consentimento; não assumir que o GTM bloqueia automaticamente todas as tags.
- GA4 e AdSense: documentação de configuração e testes.
- IAB TCF: considerar numa fase posterior; implementação requer especificação e validação próprias. Não declarar certificação sem aprovação formal.
- Webhooks assinados, API keys com escopos e rotação.

### 3.7 Facturação e planos
- Free: 1 domínio, limite mensal de scans, CMP básico, documentos e histórico limitado.
- Pro: múltiplos domínios, scans agendados, relatórios, branding removível, API e retenção ampliada.
- Agency: gestão multi-cliente, papéis, exportações e limites superiores.
- O plano nunca altera o comportamento legal essencial: rejeição, retirada e bloqueio preventivo não podem ser funcionalidades pagas.
- Billing via provider externo com webhooks idempotentes; não armazenar dados de cartão.

## 4. Arquitectura lógica

Browser visitor -> CDN/static consent runtime -> website tags and APIs.
Dashboard -> API gateway/FastAPI -> PostgreSQL.
API -> Redis queue -> isolated scanner workers (Playwright).
Workers -> scan result API -> classification engine -> inventory.
API -> document renderer -> HTML/PDF storage.
Billing provider -> signed webhook -> subscription entitlements.

Separar o runtime público do dashboard e da API administrativa. O runtime deve ser pequeno, versionado, cacheável e resiliente quando a API estiver indisponível.

## 5. Modelo de dados inicial

- users(id, email, password_hash, verified_at, mfa_state, created_at)
- organizations(id, name, plan_id, created_at)
- memberships(id, organization_id, user_id, role)
- sites(id, organization_id, canonical_domain, verification_state, created_at)
- site_configs(id, site_id, version, config_json, published_at)
- scans(id, site_id, status, scanner_version, started_at, completed_at)
- scan_pages(id, scan_id, url, status_code, scanned_at)
- technologies(id, canonical_key, vendor, default_category, evidence_url)
- scan_findings(id, scan_id, page_url, technology_id, name, domain, category, confidence, evidence_json)
- consent_receipts(id, site_id, config_version, consent_token_hash, purposes_json, created_at, expires_at, withdrawn_at)
- documents(id, site_id, kind, locale, jurisdiction, version, content, source_answers_json, created_at)
- audit_events(id, organization_id, actor_id, action, resource_type, resource_id, metadata_json, created_at)
- subscriptions(id, organization_id, provider, provider_customer_id, status, period_end)
- api_keys(id, organization_id, key_hash, scopes_json, last_used_at, revoked_at)

Use UUIDs, UTC timestamps, foreign keys, índices por tenant e políticas de retenção. Consent receipts não devem conter dados directamente identificáveis sem necessidade demonstrada.

## 6. API REST proposta

Prefixo `/api/v1`.

- `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/verify-email`
- `GET/POST /organizations`, `GET/PATCH /organizations/{id}`
- `GET/POST /sites`, `POST /sites/{id}/verify`
- `GET/POST /sites/{id}/scans`, `GET /scans/{id}`
- `GET/PATCH /sites/{id}/inventory`
- `GET/PUT /sites/{id}/configuration`
- `POST /sites/{id}/configuration/publish`
- `POST /public/consent/{site_public_id}`
- `POST /public/consent/{site_public_id}/withdraw`
- `GET/POST /sites/{id}/documents`
- `GET /sites/{id}/audit`
- `POST /webhooks/{provider}`

Aplicar paginação, validação estrita, rate limits, idempotency keys nas operações críticas e respostas de erro consistentes.

## 7. Regras de segurança do scanner

O scanner é uma superfície de risco elevada:
- aceitar apenas domínios verificados;
- resolver DNS e bloquear IPs privados, loopback, link-local, multicast e metadata endpoints;
- revalidar DNS em cada redirect e ligação para reduzir DNS rebinding;
- permitir apenas HTTP/HTTPS nas portas aprovadas;
- limitar redirects, profundidade, páginas, bytes, tempo e concorrência;
- bloquear downloads, popups, protocolos não web e acesso a ficheiros locais;
- executar browser em container sem privilégios, filesystem efémero e egress controlado;
- não enviar cookies de sessão do utilizador;
- sanitizar URLs e remover credenciais/query strings sensíveis dos logs;
- colocar resultados em quarentena e tratar HTML/scripts como dados não confiáveis.

## 8. Observabilidade e fiabilidade
- Logs estruturados sem tokens, cookies ou conteúdo pessoal desnecessário.
- Métricas: latência API, erros, scans, duração, filas, falhas de bloqueio e versão do runtime.
- Tracing distribuído nas operações API/worker.
- Alertas para falhas de consent runtime, backlog e erros de billing.
- Backups PostgreSQL cifrados e testes regulares de restauro.
- Health/readiness endpoints e deploy com migrações controladas.

## 9. Qualidade e testes
- Unit tests para regras de consentimento, classificação e templates.
- Integration tests para PostgreSQL, Redis, billing webhooks e API.
- Browser tests para aceitar, rejeitar, personalizar, retirar e persistência.
- Teste crítico: antes da escolha, nenhum cookie/script não essencial é executado.
- Testes multi-tenant: utilizador A não lê nem altera recursos de B.
- Scanner tests: SSRF, redirects, DNS rebinding, páginas lentas e conteúdo malicioso.
- Acessibilidade WCAG 2.2 AA para banner e dashboard.
- Matriz de browsers: Chromium, Firefox, WebKit; desktop e mobile.

## 10. Critérios de aceitação para lançamento
- Rejeitar opcionais com um clique, sem passos adicionais.
- Preferências não essenciais começam desactivadas quando o consentimento é exigido.
- Retirada revoga consentimento e impede futuras execuções não essenciais.
- Alterações de configuração geram nova versão auditável.
- Scans são limitados a domínios verificados e não alcançam redes privadas.
- Documentos não contêm respostas inventadas nem promessas de conformidade.
- Isolamento multi-tenant comprovado por testes.
- Política de privacidade, termos, DPA, subprocessadores e retenção publicados e revistos.
