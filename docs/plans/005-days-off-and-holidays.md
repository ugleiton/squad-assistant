# 005: Days off and holidays

Status: Proposed · Priority: Medium · Size: Medium

## Problem

A participant can be marked as absent, but someone must remember to mark and unmark them. On
holidays the reminder is sent as usual and the rotation moves on.

## Goal

Register absences and holidays ahead of time and let the assistants follow them.

## Design

- **Domain**: `Absence(member_id, start, end)` and `Holiday(date, name)`, with inclusive dates in the
  assistant's time zone. `due_daily` ignores holidays. `next_facilitator` receives only the people
  available that day.
- **Rotation rule to decide**: whether a skipped person goes first when they return or waits for
  the next turn. Suggestion: wait, which is what "Absent" does today.
- **Persistence**: two tables and a migration. Holidays belong to a calendar that assistants choose,
  because squads may be in different countries.
- **UI**: absences in the member dialog, and a page for holiday calendars with import from an
  `.ics` file.

## Acceptance criteria

- [ ] No reminder is sent on a holiday of the assistant's calendar, and the rotation does not move.
- [ ] A person on vacation is neither facilitator nor mentioned in reviews, and returns by themselves.
- [ ] With weekly rotation, an absence that starts midweek hands the rest of the week to the next person.

## Out of scope

Synchronization with HR systems or Google Calendar.
