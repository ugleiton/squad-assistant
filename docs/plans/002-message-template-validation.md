# 002: Message template validation

Status: Proposed · Priority: High (bug) · Size: Small

## Problem

The custom message of a daily assistant is rendered with `str.format`. A template with an unknown
placeholder, such as `Hi {name}`, is saved without any warning. From then on the reminder is
never sent: each attempt raises `KeyError`, visible only in the log. "Send test" answers only
`'name'`.

`str.format` also accepts attribute access (`{minutes.__class__}`), which nobody needs here.

## Goal

An invalid template cannot be saved, and the person sees which placeholder is wrong.

## Design

- **Domain**: `daily_template.py` with the allowed names (`minutes`, `time`, `facilitator`,
  `meeting_url`), `validate(template)` and `render(template, values)`. Use `string.Formatter().parse`
  and accept only plain names, without attributes, indexes, conversions or format specs.
- **Application**: `DailyReminder.render` calls `render`. If a template saved before this change is
  invalid, fall back to the default message and log a warning.
- **API**: create and update return 422 with `{"code": "invalid_template", "placeholder": "name"}`.
- **UI**: show the message in the dialog. Optionally, preview the message while typing.

## Acceptance criteria

- [ ] `Hi {name}`, `{minutes.real}` and an unclosed `{` are refused when saving.
- [ ] `{{` and `}}` still produce literal braces.
- [ ] A daily with an invalid template already in the database sends the default message.

## Out of scope

Custom templates for review messages.
