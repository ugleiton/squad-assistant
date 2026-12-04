import pytest
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app.interfaces import cli
from app.main import app

from .conftest import ADMIN, NEW_PASSWORD

PUBLIC = {"/api/auth/login", "/api/auth/logout", "/healthz", "/webhooks/gitlab/{assistant_id}"}


def all_routes() -> list[tuple[str, str]]:
    paths = [
        (method.upper(), path) for path, item in app.openapi()["paths"].items() for method in item
    ]
    hidden = [
        (method, r.path)
        for r in app.routes
        if isinstance(r, APIRoute) and not r.include_in_schema and r.path != "/{path:path}"
        for method in r.methods
    ]
    return paths + hidden


def code(response) -> str:
    return response.json()["detail"]["code"]


def test_every_route_requires_sign_in_unless_public(client):
    routes = [(m, p) for m, p in all_routes() if p not in PUBLIC]
    assert ("GET", "/docs") in routes and ("GET", "/api/users") in routes
    for method, path in routes:
        url = path.replace("{", "").replace("}", "")
        for name in ("cid", "mid", "sid", "aid", "uid"):
            url = url.replace(name, "1")
        assert client.request(method, url, json={}).status_code == 401, f"{method} {path}"


def test_temporary_password_must_be_replaced_first(client):
    me = client.post("/api/auth/login", json=ADMIN).json()
    assert me["must_change_password"] and "password_hash" not in me
    assert code(client.get("/api/squads")) == "password_change_required"
    body = {"current_password": ADMIN["password"], "new_password": "short"}
    assert code(client.post("/api/auth/password", json=body)) == "password_too_short"
    body["new_password"] = NEW_PASSWORD
    assert client.post("/api/auth/password", json=body).json()["must_change_password"] is False
    assert client.get("/api/squads").status_code == 200


def test_session_cookie_is_protected_and_ends_at_logout(client):
    r = client.post("/api/auth/login", json=ADMIN)
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    token = client.cookies["squad_session"]
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set("squad_session", token)
    assert client.get("/api/auth/me").status_code == 401


def test_editor_manages_squads_but_not_users_or_connections(editor):
    assert editor.post("/api/squads", json={"name": "Core"}).status_code == 201
    assert editor.get("/api/chat-connections").status_code == 200
    for method, path in all_routes():
        restricted = path.startswith("/api/users") or ("-connections" in path and method != "GET")
        if restricted:
            url = path.replace("{uid}", "1").replace("{cid}", "1")
            assert code(editor.request(method, url, json={})) == "admin_required", path


def test_disabling_or_resetting_a_user_ends_their_session(admin, editor):
    uid = editor.get("/api/auth/me").json()["id"]
    body = {"name": "Bia", "username": "bia", "role": "editor", "active": False}
    assert admin.put(f"/api/users/{uid}", json=body).json()["active"] is False
    assert editor.get("/api/squads").status_code == 401
    credentials = {"username": "bia", "password": "editor-password"}
    assert code(editor.post("/api/auth/login", json=credentials)) == "invalid_credentials"

    admin.put(f"/api/users/{uid}", json={**body, "active": True})
    assert editor.post("/api/auth/login", json=credentials).status_code == 200
    r = admin.post(f"/api/users/{uid}/reset-password", json={"password": "temporary-2"})
    assert r.status_code == 204
    assert editor.get("/api/auth/me").status_code == 401


def test_admin_cannot_lose_own_access(admin):
    me = admin.get("/api/auth/me").json()
    body = {"name": "Admin", "username": "admin", "role": "editor", "active": True}
    r = admin.put(f"/api/users/{me['id']}", json=body)
    assert (r.status_code, code(r)) == (409, "cannot_change_own_access")
    assert code(admin.delete(f"/api/users/{me['id']}")) == "cannot_delete_self"


def test_login_is_throttled(client):
    wrong = {**ADMIN, "password": "wrong"}
    for _ in range(5):
        assert client.post("/api/auth/login", json=wrong).status_code == 401
    assert client.post("/api/auth/login", json=ADMIN).status_code == 429


@pytest.mark.parametrize("username", ["admin", " ADMIN "])
def test_cli_recovers_a_lost_password(client, capsys, username):
    assert cli.main(["reset-password", username]) == 0
    password = capsys.readouterr().out.strip().rsplit(" ", 1)[1]
    r = TestClient(app).post("/api/auth/login", json={"username": "admin", "password": password})
    assert r.status_code == 200 and r.json()["must_change_password"]
    assert cli.main(["reset-password", "nobody"]) == 1
