# 001: Safe deletes

Status: Proposed · Priority: High (bug) · Size: Small

## Problem

Deleting something that is in use behaves differently on each database:

- **PostgreSQL**: deleting a connection used by an assistant, or a member who takes part in a
  daily, violates a foreign key and returns HTTP 500.
- **SQLite**: foreign keys are not enforced. The delete succeeds and the assistant stops working:
  "Scan now" answers `review assistant is missing its chat or GitLab connection`, and the scheduled
  scans fail only in the log.

Deleting a squad has a related problem on both databases: its id stays in
`ReviewAssistant.squad_ids`, a JSON column with no foreign key.

## Goal

The same predictable result on both databases, with a message that says what to do.

## Design

- **Connections**: refuse with HTTP 409 and `{"code": "in_use", "used_by": ["Reviews back-end"]}`.
- **Members**: remove them from squads and daily participants, and clear them as current
  facilitator and in `DailyRun.facilitator_id`.
- **Squads**: remove the id from every `squad_ids`. Refuse if a daily assistant references it.
- Put these rules in an application use case with a repository port. They no longer fit the
  "configuration CRUD has no business rules" exception in `CLAUDE.md`.
- Enable `PRAGMA foreign_keys=ON` on SQLite connections, so tests catch the next case. Alembic batch
  migrations recreate tables, so the pragma must be off while they run.
- UI: translate `errors.in_use` and list the assistants that use the item.

## Acceptance criteria

- [ ] Deleting a connection in use returns 409 with the assistant names, on SQLite and PostgreSQL.
- [ ] Deleting a member in a daily returns 204, and the next reminder picks a remaining participant.
- [ ] Deleting a squad leaves no reference to it in review assistants.
- [ ] Existing databases that already have orphan rows still start.

## Out of scope

Undo, and a trash for deleted items.
