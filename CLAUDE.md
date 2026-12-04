# CLAUDE.md

Guidance for Claude Code (and other AI agents) working in this repository.

## What this is

Squad Assistant: an open source, self-hosted bot for squads on Slack and Mattermost.

- **Review assistants** watch a review channel for GitLab merge request links, mark each thread
  with a status emoji, mention the author's squad, and post pipeline and merge updates. GitLab
  calls `/webhooks/gitlab/{assistant_id}` with a per-assistant secret token.
- **Daily assistants** send a reminder before each stand-up (per weekday schedule, time zone,
  facilitator rotation by day or week), via the bot or an incoming webhook.

The admin UI and API require sign in. **Users** (accounts, roles admin and editor) are not the same
as **members** (people the bot mentions).

Many assistants of each kind can exist, each with its own settings stored in the database.

## Stack

- Backend: Python 3.11+, FastAPI, SQLModel (SQLAlchemy 2), APScheduler (in-process), httpx,
  organized in Clean Architecture layers (see below).
- Database: SQLite by default; PostgreSQL via `SQUAD_DATABASE_URL=postgresql+psycopg://...`.
  Everything must work on both. Use portable types (`JSON` columns, no Postgres-only features).
- Frontend: React 19 + Vite + TypeScript, react-i18next. Built into `backend/app/static` in the
  Docker image and served by FastAPI.
- Deploy: one Docker image (API + UI + scheduler), `docker-compose.yml` with optional Postgres.

## Architecture (Clean Architecture)

The backend is split in four layers. Dependencies point inward only:

```
interfaces  ──►  infrastructure  ──►  application  ──►  domain
(FastAPI)        (DB, Slack, GitLab)   (use cases, ports)  (entities, rules)
```

- **domain**: entities (plain dataclasses), enums, and pure business rules. Standard library only.
- **application**: use cases (`ReviewTracker`, `DailyReminder`, `AccountService`) and the **ports** they depend on
  (`ChatProvider`, `GitLabGateway`, `Translator`, `ReviewRepository`, `DailyRepository`,
  `UserRepository`, `PasswordHasher`).
  Imports only `domain` and the standard library: no FastAPI, SQLModel or httpx.
- **infrastructure**: adapters that implement the ports (SQLModel repositories, Slack/Mattermost/
  webhook clients, GitLab client, i18n catalogs, encryption, config, scheduler) and
  `container.py`, which wires use cases to adapters. Never imports `interfaces`.
- **interfaces**: FastAPI routers and schemas. Business flows (scan, webhook handling, reminders)
  go through use cases via `infrastructure.container`. Configuration CRUD (connections, squads,
  members, assistants) has no business rules and talks to the persistence models directly.
- `app/main.py` is the composition root (app, routers, scheduler lifespan).

`tests/test_architecture.py` enforces these rules; keep it green instead of weakening it.

## Layout

```
backend/
  app/
    main.py                     composition root
    domain/
      entities.py               Member, ReviewAssistant, ReviewThread, DailyAssistant, ...
      accounts.py               User, UserSession, password and access rules, AccountError
      enums.py                  ReviewState, RotationMode, DeliveryMode, ChatProviderType, defaults
      review_state.py           compute_state(): review status rules
      squads.py                 squad_mates(): who to mention (author by chat id or GitLab user)
      mr_links.py               GitLab MR link parsing and project filter
      rotation.py               facilitator rotation (none / daily / weekly)
      daily_schedule.py         due_daily(): when a reminder must be sent
    application/
      ports.py                  ChatProvider, GitLabGateway, Translator, repositories
      review/tracker.py         ReviewTracker: scan channel, refresh threads, GitLab events
      review/webhook_auth.py    webhook token generation, hashing and verification
      accounts/service.py       AccountService: first admin, sign in, sessions, user management
      accounts/throttle.py      LoginThrottle: limits password attempts (in memory)
      daily/reminder.py         DailyReminder: tick, render, send_test
    infrastructure/
      config.py                 Settings (env prefix SQUAD_)
      container.py              builds use cases with their adapters
      persistence/              db.py (engine), models.py (ORM tables), mappers.py, repositories.py,
                                migrate.py + migrations/ (Alembic)
      chat/                     slack.py, mattermost.py, webhook.py, factory.py
      gitlab/client.py          GitLab REST adapter (MR status, approvals, discussions)
      i18n.py, locales/*.json   bot message catalogs (en, pt_BR)
      security.py               Fernet encryption of stored secrets, scrypt password hashing
      scheduler.py              one-minute jobs fanning out to due assistants
    interfaces/api/             routers: auth, users, connections, squads, review, daily, webhooks;
                                schemas; deps (session cookie, require_user, require_admin)
    interfaces/cli.py           server-side commands (reset-password)
  tests/
    domain/                     pure rule tests
    application/                use case tests with in-memory fakes (tests/fakes.py)
    infrastructure/             repository tests on in-memory SQLite
    interfaces/                 API tests (TestClient)
    test_architecture.py        dependency rule
frontend/
  src/App.tsx                   session check, sidebar and hash routes
  src/auth.tsx                  sign in and password screens
  src/ui.tsx                    shared components: Page, List, Row, FormModal, Field, toasts
  src/styles.css                Slack theme (aubergine sidebar, green primary buttons, Lato)
  src/pages/                    ReviewAssistants, DailyAssistants, Squads, Members, Connections, Users
  src/locales/                  en.json, pt-BR.json
  src/api.ts                    fetch wrapper and types
docs/plans/                     improvement plans, one file each; read the matching one before starting
.github/workflows/              ci.yml (lint, tests, builds), docker-publish.yml (Docker Hub)
```

## Adding a feature

1. Put the rule in `domain` as a pure function or entity method, with a test in `tests/domain`.
2. If it needs I/O, add or extend a port in `application/ports.py` and use it from a use case;
   test the use case with fakes in `tests/fakes.py`.
3. Implement the port in `infrastructure` (for chat: both Slack and Mattermost) and wire it in
   `infrastructure/container.py`.
4. Expose it in `interfaces/api` if the UI needs it.

## Commands

```bash
# backend (from backend/)
pip install -e ".[dev]"
uvicorn app.main:app --reload        # http://localhost:8000/docs
pytest -q
ruff check app tests && ruff format app tests

# frontend (from frontend/)
npm install
npm run dev                          # http://localhost:5173, proxies /api and /webhooks to :8000
npm run build                        # type check + build

# migrations (from backend/)
alembic revision --autogenerate -m "describe change"
alembic upgrade head

# whole app
docker compose up -d                 # SQLite
docker compose --profile postgres up -d
```

CI (`ci.yml`) runs `ruff check`, `ruff format --check`, `pytest`, the Alembic migrations on
PostgreSQL, `npm run build` and `docker build`. Keep all of them green.

## Conventions

- **i18n is required.** Never hardcode user-facing text.
  - Bot messages: add the key to every file in `backend/app/infrastructure/locales/` (at least `en` and
    `pt_BR`). Use cases receive a `Translator` and call it with `assistant.language`.
  - UI: add the key to `frontend/src/locales/en.json` and `pt-BR.json`.
- **Secrets** (bot tokens, GitLab tokens, incoming webhook URLs) are stored with
  `security.encrypt()` and never returned by the API; responses expose `has_token`-style flags.
  The GitLab webhook token is only stored as a SHA-256 hash and shown once on creation/regeneration.
- **Access**: every route requires sign in. Routers included in `api` (`main.py`) get `require_user`;
  add `require_admin` to anything that touches users or tokens. Hiding something in the UI is not
  access control. `tests/interfaces/test_access.py` walks every route and fails if one is open; a new
  public route must be added to `PUBLIC` there, with a reason.
- **Account errors** are `AccountError(code)`; map the status in `interfaces/api/deps.py` and add
  `errors.<code>` to both UI locale files.
- **Error messages sent to the UI** must not contain request URLs: an incoming webhook URL is a secret.
- **UI**: build pages with the components of `src/ui.tsx` and the CSS variables of `styles.css`. Create
  and edit in a `FormModal`, confirm deletes with `ConfirmDelete`. Fonts are bundled, never loaded
  from other sites. Do not use Slack's logo.
- **Use cases are opened with `async with container.review_tracker(...)` /
  `container.daily_reminder(...)`** so HTTP clients are closed.
- **Errors from Slack, Mattermost or GitLab** surface as HTTP 502 in the admin API. The GitLab
  webhook always answers 200 (GitLab disables failing hooks); the next scan reconciles.
- **Chat platforms**: new behavior goes through the `ChatProvider` port and must be
  implemented for both Slack and Mattermost. Emoji names are passed without colons. The
  incoming-webhook provider can only post messages (fine for dailies, not for reviews).
- **Business rules stay pure and tested** in `domain/` (`review_state.py`, `rotation.py`,
  `daily_schedule.py`). Change the tests alongside the rules.
- **Datetimes** are timezone-aware UTC in the database (`domain.entities.utcnow()`); daily schedules are
  wall-clock times interpreted in the assistant's `timezone`.
- **Schema changes** go through Alembic. Change `infrastructure/persistence/models.py`, then from
  `backend/` run `alembic revision --autogenerate -m "..."` and review the file in
  `infrastructure/persistence/migrations/versions/` (number revisions `0004`, `0005`, ...).
  Migrations run automatically on startup (`persistence/migrate.py`); databases created by
  v0.1 without Alembic are stamped as `0001` first. CI checks the migrations on PostgreSQL
  (`alembic check`), and `tests/infrastructure/test_migrations.py` checks them on SQLite.
- Tests must not hit the network: use the fakes in `tests/fakes.py` or `respx`.
- Code style: ruff (line length 100). Python type hints everywhere.
- Docs: README.md (English) and README.pt-BR.md. Contributions may be in English or Portuguese.

## Review states (default emojis)

| State | Rule | Emoji |
|---|---|---|
| awaiting_review | no comments and no approval | `hourglass_flowing_sand` |
| in_review | comments exist and discussions are still open | `mag` |
| resolved | MR approved or every resolvable discussion resolved | `white_check_mark` |
| merged | MR merged | `rocket` |
| closed | MR closed without merge | `heavy_check_mark` (gray check) |
