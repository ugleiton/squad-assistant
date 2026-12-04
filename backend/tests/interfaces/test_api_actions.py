from urllib.parse import urlparse

import httpx
import respx


@respx.mock
def test_connection_tests_store_bot_id_and_report_gitlab_user(admin):
    respx.get("https://slack.com/api/auth.test").mock(
        return_value=httpx.Response(200, json={"ok": True, "user_id": "UBOT"})
    )
    respx.get("https://gl.example.com/api/v4/user").mock(
        return_value=httpx.Response(200, json={"username": "squad-bot"})
    )
    chat = admin.post(
        "/api/chat-connections", json={"name": "S", "provider": "slack", "bot_token": "x"}
    ).json()
    r = admin.post(f"/api/chat-connections/{chat['id']}/test")
    assert r.json() == {"ok": True, "bot_user_id": "UBOT"}
    assert admin.get("/api/chat-connections").json()[0]["bot_user_id"] == "UBOT"

    gl = admin.post(
        "/api/gitlab-connections",
        json={"name": "G", "base_url": "https://gl.example.com", "access_token": "t"},
    ).json()
    assert admin.post(f"/api/gitlab-connections/{gl['id']}/test").json()["username"] == "squad-bot"


@respx.mock
def test_upstream_errors_become_502(admin):
    respx.get("https://slack.com/api/auth.test").mock(
        return_value=httpx.Response(200, json={"ok": False, "error": "invalid_auth"})
    )
    chat = admin.post(
        "/api/chat-connections", json={"name": "S", "provider": "slack", "bot_token": "bad"}
    ).json()
    r = admin.post(f"/api/chat-connections/{chat['id']}/test")
    assert r.status_code == 502 and "invalid_auth" in r.json()["detail"]


@respx.mock
def test_daily_send_test_through_mattermost_webhook(admin):
    hook = respx.post("https://mm.example.com/hooks/abc").mock(return_value=httpx.Response(200))
    ana = admin.post("/api/members", json={"name": "Ana", "chat_username": "ana"}).json()
    body = {
        "name": "Daily",
        "delivery": "webhook",
        "webhook_url": "https://mm.example.com/hooks/abc",
        "webhook_platform": "mattermost",
        "language": "pt_BR",
        "schedules": [{"weekday": 0, "time": "09:30"}],
        "participants": [{"member_id": ana["id"]}],
    }
    d = admin.post("/api/daily-assistants", json=body).json()
    assert d["webhook_platform"] == "mattermost"
    text = admin.post(f"/api/daily-assistants/{d['id']}/send-test").json()["text"]
    assert "@ana" in text and "Daily em" in text
    assert hook.called

    no_url = {**body, "webhook_url": None}
    assert admin.post("/api/daily-assistants", json=no_url).status_code == 422


@respx.mock
def test_upstream_errors_do_not_reveal_the_webhook_url(admin):
    respx.post("https://hooks.example.com/secret-path").mock(return_value=httpx.Response(404))
    body = {
        "name": "Daily",
        "delivery": "webhook",
        "webhook_url": "https://hooks.example.com/secret-path",
    }
    d = admin.post("/api/daily-assistants", json=body).json()
    r = admin.post(f"/api/daily-assistants/{d['id']}/send-test")
    assert r.status_code == 502 and "hooks.example.com answered 404" in r.json()["detail"]
    assert "secret-path" not in r.text


def test_review_webhook_answers_200_even_if_chat_fails(admin):
    chat = admin.post(
        "/api/chat-connections",
        json={
            "name": "MM",
            "provider": "mattermost",
            "base_url": "https://mm.invalid",
            "bot_token": "x",
        },
    ).json()
    gl = admin.post("/api/gitlab-connections", json={"name": "G", "access_token": "t"}).json()
    creds = admin.post(
        "/api/review-assistants",
        json={
            "name": "R",
            "chat_connection_id": chat["id"],
            "channel_id": "C",
            "gitlab_connection_id": gl["id"],
        },
    ).json()
    # no thread linked yet -> nothing to do, but the call path must not error
    event = {
        "object_kind": "merge_request",
        "project": {"path_with_namespace": "g/app"},
        "object_attributes": {"iid": 1, "action": "open"},
    }
    r = admin.post(
        urlparse(creds["webhook_url"]).path,
        json=event,
        headers={"X-Gitlab-Token": creds["webhook_token"]},
    )
    assert r.status_code == 200 and r.json() == {"threads": 0}
