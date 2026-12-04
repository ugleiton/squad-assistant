# 006: Audit log

Status: Proposed · Priority: Medium · Size: Small

## Problem

Now that several people can sign in, nobody can tell who changed an assistant, replaced a token or
removed a user.

## Goal

Administrators can see who did what, and when.

## Design

- **Domain**: `AuditEntry(at, user_id, username, action, target_type, target_id, target_name)`. Keep the
  username as text, so the entry survives the deletion of the user.
- **What is recorded**: sign in (success and failure), password changes and resets, and every create,
  update and delete. Record the names of changed fields, never the values: some are secrets.
- **Application**: an `AuditLog` port called by `AccountService` and by the CRUD routers.
- **API and UI**: `GET /api/audit` for administrators, paginated, with filters by user and type. An
  "Activity" page under Administration.
- **Retention**: `SQUAD_AUDIT_DAYS` (default 180), cleaned by the scheduler.

## Acceptance criteria

- [ ] Each action above creates exactly one entry with the right author.
- [ ] No password, token or webhook URL is stored.
- [ ] Editors cannot read the log.
- [ ] A test fails if a new route that changes data does not record an entry.

## Out of scope

Reverting changes, and sending the log to external systems.
