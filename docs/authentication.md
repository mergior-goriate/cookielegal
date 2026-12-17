# Authentication and organization access

`POST /api/v1/auth/register` creates a user, free workspace and owner membership in a single PostgreSQL transaction. Email is validated, normalized and constrained by a unique index. `POST /api/v1/auth/login` returns a 30-minute Argon2-authenticated HS256 access token. Send it as `Authorization: Bearer <token>` to `GET /api/v1/auth/me` and organization routes.

`POST /api/v1/auth/logout` revokes the presented token by storing its digest in Redis for one access-token lifetime. Other sessions stay active. The dashboard holds the access token in memory. Reloading the dashboard requires a new sign-in. Redis must remain available for authenticated requests and must preserve revocation keys across restarts. Provision Redis with persistent storage and a no-eviction policy for these keys.

Read access to organization and site records requires membership. Website creation requires the owner or administrator role. Organization creation assigns the account that made the request as owner. Users outside an organization receive a 404 for its resources.

Redis limits registrations to 10 per IP per minute and login attempts to 60 per IP and 15 per account per minute. Only forward client addresses through trusted proxies. In production, generate a random signing key with `python -c 'import secrets; print(secrets.token_urlsafe(32))'` and configure exact HTTPS origins. Token responses are marked `no-store`. Auth body validation errors omit submitted authentication values.

`PATCH /api/v1/auth/me` updates the display name. `POST /api/v1/auth/password` requires the current password and increments the session version in the same PostgreSQL transaction as the new Argon2 hash. Previous tokens for that user are then rejected on every device.

Before public launch, configure HTTPS, email verification, password recovery, MFA, operational audit logging and monitoring. New accounts have a null `email_verified_at`. Session listing and refresh-token rotation remain open.

Run the integration tests against disposable, migrated PostgreSQL and an isolated Redis database using `COOKIELEGAL_INTEGRATION_TESTS=1 pytest -q`. The browser test in `apps/web` uses the same services and starts the API and a preview of the production dashboard build. Its workflow creates its own accounts and data.
