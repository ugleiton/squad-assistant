import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session

from app.infrastructure import container
from app.infrastructure.persistence import db
from app.interfaces.api import auth
from app.main import app

ADMIN = {"username": "admin", "password": "first-password"}
NEW_PASSWORD = "admin-password"


@pytest.fixture
def client(engine, monkeypatch):
    """Signed out client on a database with the first admin, as created by the Docker variables."""

    def _session():
        with Session(engine) as s:
            yield s

    monkeypatch.setattr(db, "engine", engine)
    monkeypatch.setattr(db, "init_db", lambda: None)  # the engine fixture already has the tables
    monkeypatch.setattr(auth.throttle, "_attempts", {})
    with Session(engine) as s:
        container.account_service(s).ensure_first_admin(**ADMIN)
    app.dependency_overrides[db.get_session] = _session
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def sign_in(client: TestClient, username: str, password: str, new_password: str) -> None:
    """Sign in with a temporary password and replace it."""
    body = {"username": username, "password": password}
    assert client.post("/api/auth/login", json=body).status_code == 200
    body = {"current_password": password, "new_password": new_password}
    assert client.post("/api/auth/password", json=body).status_code == 200


@pytest.fixture
def admin(client):
    sign_in(client, **ADMIN, new_password=NEW_PASSWORD)
    return client


@pytest.fixture
def editor(admin):
    """Second client, signed in as an editor."""
    body = {"name": "Bia", "username": "bia", "password": "temporary-1", "role": "editor"}
    assert admin.post("/api/users", json=body).status_code == 201
    c = TestClient(app)
    sign_in(c, "bia", "temporary-1", "editor-password")
    return c
