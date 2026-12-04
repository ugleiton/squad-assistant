# Improvement plans

One file per improvement, written so that anyone can pick it up and open a pull request.

| # | Plan | Priority | Size | Status |
|---|---|---|---|---|
| 001 | [Safe deletes](001-safe-deletes.md) | High (bug) | Small | Proposed |
| 002 | [Message template validation](002-message-template-validation.md) | High (bug) | Small | Proposed |
| 003 | [Assistant health](003-assistant-health.md) | High | Medium | Proposed |
| 004 | [Channel and member pickers](004-channel-and-member-pickers.md) | Medium | Medium | Proposed |
| 005 | [Days off and holidays](005-days-off-and-holidays.md) | Medium | Medium | Proposed |
| 006 | [Audit log](006-audit-log.md) | Medium | Small | Proposed |
| 007 | [Single sign-on (OIDC)](007-single-sign-on.md) | Medium | Large | Proposed |
| 008 | [API tokens](008-api-tokens.md) | Low | Small | Proposed |
| 009 | [Browser tests in CI](009-browser-tests.md) | Medium | Small | Proposed |

Suggested order: 001 and 002 fix existing bugs. 003 makes failures visible, which helps everything
after it. 009 is worth doing before the next large UI change.

## Writing a plan

Copy the sections of an existing file: **Problem** (what happens today), **Goal**, **Design**
(domain, application, infrastructure, API and UI, as needed), **Acceptance criteria** and
**Out of scope**. Status goes from *Proposed* to *In progress* to *Done*; update the table too.
