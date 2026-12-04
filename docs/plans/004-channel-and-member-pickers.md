# 004: Channel and member pickers

Status: Proposed · Priority: Medium · Size: Medium

## Problem

Channels and people are configured by typing IDs such as `C0123ABCD`, which must be copied from
Slack or Mattermost one by one. A typo is noticed only when the bot fails.

## Goal

Choose channels and people by name, and import a squad in a few clicks.

## Design

- **Port**: `ChatProvider.list_channels()` and `list_users()`, returning id, name and, for users,
  username. Implement both for Slack (`conversations.list`, `users.list`, paginated) and Mattermost
  (channels of the bot's teams, users by team).
- **API**: `GET /api/chat-connections/{id}/channels` and `/users`, for any signed in user. Cache for a
  few minutes in memory, because Slack limits these methods.
- **UI**: a searchable field that still accepts a typed ID, for when the listing is not allowed.
  In Members, "Import from chat" with multiple selection, skipping people already registered.
- **Docs**: new optional Slack scopes `channels:read`, `groups:read` and `users:read`.

## Acceptance criteria

- [ ] A channel can be chosen by name on Slack and on Mattermost.
- [ ] Private channels appear only if the bot is in them.
- [ ] Without the new scopes the field still works with a typed ID and explains what is missing.
- [ ] Importing twice does not duplicate members.

## Out of scope

Automatic synchronization of squads with chat user groups.
