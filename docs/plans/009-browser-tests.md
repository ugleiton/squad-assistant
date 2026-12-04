# 009: Browser tests in CI

Status: Proposed · Priority: Medium · Size: Small

## Problem

The frontend has only the type check. A broken form, sign in or permission in the UI is found by hand.

## Goal

CI opens the real application and covers the main path.

## Design

- Playwright in `frontend/e2e`, running against the Docker image built by the CI, with SQLite and
  `SQUAD_SCHEDULER_ENABLED=false`.
- Chat and GitLab replaced by a small fake server. Mattermost and GitLab connections accept a
  `base_url`, so the application needs no change.
- Scenarios:
  1. First sign in, forced password change, sign out.
  2. Connection, member, squad, then a review assistant, checking the webhook token dialog.
  3. Daily assistant with rotation order and an absent person, then "Send test".
  4. An editor does not see Administration, and loses access when disabled.
  5. The same navigation on a 390 px wide screen.
- `axe` on each page, for accessibility.
- A check that `en.json` and `pt-BR.json` have the same keys.

## Acceptance criteria

- [ ] The job runs on every pull request in less than five minutes.
- [ ] On failure, the trace and screenshots are available as artifacts.

## Out of scope

Visual regression by image comparison.
