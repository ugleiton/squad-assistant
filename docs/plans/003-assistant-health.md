# 003: Assistant health

Status: Proposed · Priority: High · Size: Medium

## Problem

When a token expires, the bot leaves a channel or GitLab is down, scheduled scans and reminders
fail only in the server log. In the UI the assistant still shows as "Enabled", so the squad finds
out when a reminder does not arrive. The GitLab webhook also answers 200 on failures, by design.

## Goal

Anyone who opens the UI can tell whether each assistant is working and, if not, why.

## Design

- **Domain**: `AssistantHealth` with `last_success_at`, `last_error_at`, `last_error` and
  `consecutive_failures`. The status is *ok*, *failing* (last run failed) or *never ran*.
- **Application**: a repository port records the result of each scan, reminder and webhook event.
- **Infrastructure**: one table keyed by assistant kind and id, with an Alembic migration. The
  scheduler records success and failure where it now only logs.
- **Error text**: reuse the rule of the 502 handler in `main.py`. Never store a full URL, because an
  incoming webhook URL is a secret.
- **API**: add `health` to the review and daily assistant responses.
- **UI**: a "Failing" badge with the error and the time, and the last successful run in the details.

Review assistants have a second gap to close here: `ReviewTracker.scan` catches errors per thread,
so a GitLab outage counts as a successful scan. It must report how many threads failed.

## Acceptance criteria

- [ ] With an invalid bot token, the assistant shows "Failing" and the reason after the next scan.
- [ ] With GitLab down and open threads, the scan is reported as failing.
- [ ] The badge clears after the next success.
- [ ] No token or webhook URL appears in the stored error.

## Out of scope

Alerts by email or chat, and Prometheus metrics. Both can build on this data.
