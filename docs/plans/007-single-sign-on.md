# 007: Single sign-on (OIDC)

Status: Proposed · Priority: Medium · Size: Large

## Problem

Accounts exist only in this tool. A person who leaves the company keeps access until an
administrator remembers to remove them, and there is one more password to manage.

## Goal

Sign in with the company's provider (GitLab, Google, Slack, Keycloak) through OpenID Connect,
keeping local accounts as an option.

## Design

- **Settings**: `SQUAD_OIDC_ISSUER`, `SQUAD_OIDC_CLIENT_ID`, `SQUAD_OIDC_CLIENT_SECRET`,
  `SQUAD_OIDC_ALLOWED_DOMAINS` and `SQUAD_OIDC_AUTO_CREATE` (default off).
- **Flow**: authorization code with PKCE, `state` and `nonce`. After validating the ID token, open the
  same session used today, so the rest of the application does not change.
- **Cookies**: the session cookie is `SameSite=Strict` and is not sent on the redirect back from the
  provider. Keep `state` and `nonce` in a separate, short-lived `SameSite=Lax` cookie.
- **Accounts**: link by issuer and `sub`, never only by email. The first link needs a verified email equal
  to the username, or an administrator. `password_hash` becomes optional.
- **Auto-created users** start as editors.
- **UI**: a "Continue with ..." button on the sign in page. `SQUAD_LOCAL_LOGIN=false` hides the password
  form, and the `reset-password` command keeps working for recovery.

## Acceptance criteria

- [ ] Sign in works with GitLab and Keycloak.
- [ ] Wrong `state`, `nonce`, audience, issuer or signature, and an unverified email, are refused.
- [ ] A disabled user cannot sign in with the provider.
- [ ] Without the OIDC variables nothing changes.

## Out of scope

SAML, SCIM, and roles from provider groups. Ending sessions when the provider disables a person is
also out: until then, `SQUAD_SESSION_HOURS` limits how long access lasts.
