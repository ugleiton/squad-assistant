# 008: API tokens

Status: Proposed · Priority: Low · Size: Small

## Problem

The API used to accept HTTP Basic. With sessions, a script has to sign in with a person's
password and keep the cookie.

## Goal

Automation uses its own token, which can be revoked without touching anyone's password.

## Design

- **Domain**: `ApiToken(name, token_hash, user_id, expires_at, last_used_at)`. The token acts as its owner,
  with the owner's current role, and stops working if the owner is disabled or deleted.
- **Format**: `sqa_` plus a random value, stored as SHA-256 and shown once, like the webhook token.
- **API**: `signed_in_user` also accepts `Authorization: Bearer`. Tokens cannot manage users, change
  passwords or create other tokens.
- **UI**: "API tokens" in the account area, with name, expiration, last use and revoke.

## Acceptance criteria

- [ ] A token can list and change assistants according to the owner's role.
- [ ] Revoked and expired tokens, and tokens of disabled users, return 401.
- [ ] A token gets 403 on `/api/users` and `/api/auth/password`, even if the owner is an administrator.

## Out of scope

Scopes per token.
