"""Composition root: builds the FastAPI app, wires routers and starts the scheduler."""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlmodel import Session

from . import __version__
from .domain.accounts import AccountError
from .domain.enums import DEFAULT_REVIEW_EMOJIS, DEFAULT_REVIEW_FEATURES
from .infrastructure import container
from .infrastructure.chat.slack import SlackError as UpstreamError
from .infrastructure.config import get_settings
from .infrastructure.i18n import available_languages
from .infrastructure.persistence import db
from .interfaces.api import auth, connections, daily, review, squads, users, webhooks
from .interfaces.api.deps import account_error_handler, require_user

logging.basicConfig(level=logging.INFO)
log = logging.getLogger(__name__)
STATIC_DIR = Path(__file__).parent / "static"


def create_first_admin() -> None:
    settings = get_settings()
    with Session(db.engine) as s:
        password = container.account_service(s).ensure_first_admin(
            settings.admin_user, settings.admin_password
        )
    if password:
        log.warning(
            "SQUAD_ADMIN_PASSWORD is not set. First sign in: user %r, temporary password %s",
            settings.admin_user,
            password,
        )


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    create_first_admin()
    scheduler = None
    if get_settings().scheduler_enabled:
        from .infrastructure.scheduler import build_scheduler

        scheduler = build_scheduler()
        scheduler.start()
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


# The built-in docs are public, so they are replaced below by routes that require a signed in user.
app = FastAPI(
    title="Squad Assistant",
    version=__version__,
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
app.add_exception_handler(AccountError, account_error_handler)


@app.exception_handler(httpx.HTTPError)
@app.exception_handler(UpstreamError)
async def upstream_error(request: Request, exc: Exception):
    """Errors from Slack, Mattermost or GitLab are shown to the admin instead of a bare 500."""
    message = str(exc)
    if isinstance(exc, httpx.HTTPStatusError):
        # The default message has the full URL, and an incoming webhook URL is a secret.
        message = f"{exc.request.url.host} answered {exc.response.status_code}"
    return JSONResponse(status_code=502, content={"detail": f"{type(exc).__name__}: {message}"})


@app.exception_handler(LookupError)
async def missing_config(request: Request, exc: LookupError):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


api = APIRouter(prefix="/api", dependencies=[Depends(require_user)])
for r in (connections.router, squads.router, review.router, daily.router, users.router):
    api.include_router(r)


@api.get("/meta", tags=["meta"])
def meta():
    return {
        "version": __version__,
        "languages": available_languages(),
        "default_language": get_settings().default_language,
        "review_emojis": DEFAULT_REVIEW_EMOJIS,
        "review_features": DEFAULT_REVIEW_FEATURES,
    }


app.include_router(auth.router, prefix="/api")  # the only API routes open to signed out users
app.include_router(api)
app.include_router(webhooks.router)


@app.get("/openapi.json", include_in_schema=False, dependencies=[Depends(require_user)])
def openapi_schema():
    return app.openapi()


@app.get("/docs", include_in_schema=False, dependencies=[Depends(require_user)])
def api_docs():
    return get_swagger_ui_html(openapi_url="/openapi.json", title=app.title)


@app.get("/healthz", include_in_schema=False)
def healthz():
    return {"ok": True}


if STATIC_DIR.exists():  # built React app (see Dockerfile)
    app.mount("/assets", StaticFiles(directory=STATIC_DIR / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        file = (STATIC_DIR / path).resolve()
        inside = file.is_relative_to(STATIC_DIR.resolve())
        return FileResponse(file if inside and file.is_file() else STATIC_DIR / "index.html")
