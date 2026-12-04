def test_review_assistant_webhook_token_flow(admin):
    chat = admin.post(
        "/api/chat-connections",
        json={"name": "Slack", "provider": "slack", "bot_token": "xoxb-1"},
    ).json()
    assert chat["has_token"] and "bot_token" not in chat
    gl = admin.post("/api/gitlab-connections", json={"name": "GL", "access_token": "glpat"}).json()
    creds = admin.post(
        "/api/review-assistants",
        json={
            "name": "R",
            "chat_connection_id": chat["id"],
            "channel_id": "C1",
            "gitlab_connection_id": gl["id"],
        },
    ).json()
    assert creds["webhook_url"].endswith("/webhooks/gitlab/1")
    token = creds["webhook_token"]

    ping = {"object_kind": "push", "project": {"path_with_namespace": "g/app"}}
    assert admin.post("/webhooks/gitlab/1", json=ping).status_code == 401
    assert (
        admin.post("/webhooks/gitlab/1", json=ping, headers={"X-Gitlab-Token": "no"}).status_code
        == 401
    )
    r = admin.post("/webhooks/gitlab/1", json=ping, headers={"X-Gitlab-Token": token})
    assert r.status_code == 200 and r.json() == {"threads": 0}

    assert admin.get("/api/meta").json()["languages"] == ["en", "pt_BR"]


def test_daily_assistant_crud(admin):
    m = admin.post("/api/members", json={"name": "Ana", "chat_user_id": "U1"}).json()
    body = {
        "name": "Daily",
        "delivery": "webhook",
        "webhook_url": "https://hooks.example/x",
        "timezone": "America/Sao_Paulo",
        "rotation_mode": "weekly",
        "schedules": [{"weekday": 0, "time": "09:30"}, {"weekday": 4, "time": "10:00"}],
        "participants": [{"member_id": m["id"]}],
    }
    d = admin.post("/api/daily-assistants", json=body).json()
    assert d["has_webhook_url"] and "webhook_url" not in d or d.get("webhook_url") is None
    assert len(d["schedules"]) == 2
    assert (
        admin.post("/api/daily-assistants", json={**body, "timezone": "Mars/Base"}).status_code
        == 422
    )
