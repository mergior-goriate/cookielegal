# Authentication foundation

The API provides email/password registration, login and a short-lived JWT access token.

## Endpoints

- `POST /api/v1/auth/register`: creates a user, a free workspace and an owner membership.
- `POST /api/v1/auth/login`: validates credentials and returns an access token.
- `GET /api/v1/auth/me`: returns the authenticated user's profile. Send the token as `Authorization: Bearer <token>`.

## Security properties

- Passwords are hashed with Argon2 using pwdlib's recommended configuration.
- Access tokens are signed with HS256 and expire after 30 minutes.
- Tokens are accepted only when their type is `access`; inactive users cannot authenticate.
- Login errors do not disclose whether an email address is registered.
- Registration normalizes email addresses and handles duplicate-account races.
- The initial workspace membership is assigned the `owner` role.
- Production configuration refuses the development signing key and requires a key of at least 32 characters.

## Production requirements not yet implemented

This is an authentication foundation, not a production-complete identity system. Before public launch, configure HTTPS, rate limiting and abuse controls, email verification and password-reset delivery, refresh-token rotation/revocation, MFA, audit logging and security monitoring. Email verification is not represented as complete: new accounts currently have a null `email_verified_at`.

Organization-scoped authorization must be applied to every resource endpoint before enabling those endpoints in production. The existing development resource routes remain disabled in production.
