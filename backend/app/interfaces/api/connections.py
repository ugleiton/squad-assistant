from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from ...infrastructure.chat import provider_for_connection
from ...infrastructure.gitlab.client import GitLabClient
from ...infrastructure.persistence.db import get_session
from ...infrastructure.persistence.models import ChatConnection, GitLabConnection
from ...infrastructure.security import decrypt, encrypt
from .deps import require_admin
from .schemas import ChatConnectionIn, ChatConnectionOut, GitLabConnectionIn, GitLabConnectionOut

router = APIRouter(tags=["connections"])
admin_only = [Depends(require_admin)]  # connections hold the bot and GitLab tokens


def _chat_out(c: ChatConnection) -> ChatConnectionOut:
    return ChatConnectionOut(
        id=c.id,
        name=c.name,
        provider=c.provider,
        base_url=c.base_url,
        bot_user_id=c.bot_user_id,
        has_token=bool(c.bot_token),
    )


def _gl_out(c: GitLabConnection) -> GitLabConnectionOut:
    return GitLabConnectionOut(
        id=c.id, name=c.name, base_url=c.base_url, has_token=bool(c.access_token)
    )


@router.get("/chat-connections", response_model=list[ChatConnectionOut])
def list_chat(s: Session = Depends(get_session)):
    return [_chat_out(c) for c in s.exec(select(ChatConnection)).all()]


@router.post(
    "/chat-connections", response_model=ChatConnectionOut, status_code=201, dependencies=admin_only
)
def create_chat(body: ChatConnectionIn, s: Session = Depends(get_session)):
    c = ChatConnection(**body.model_dump(exclude={"bot_token"}), bot_token=encrypt(body.bot_token))
    s.add(c)
    s.commit()
    s.refresh(c)
    return _chat_out(c)


@router.put("/chat-connections/{cid}", response_model=ChatConnectionOut, dependencies=admin_only)
def update_chat(cid: int, body: ChatConnectionIn, s: Session = Depends(get_session)):
    c = s.get(ChatConnection, cid) or _404()
    for k, v in body.model_dump(exclude={"bot_token"}).items():
        setattr(c, k, v)
    if body.bot_token:
        c.bot_token = encrypt(body.bot_token)
    s.add(c)
    s.commit()
    s.refresh(c)
    return _chat_out(c)


@router.delete("/chat-connections/{cid}", status_code=204, dependencies=admin_only)
def delete_chat(cid: int, s: Session = Depends(get_session)):
    s.delete(s.get(ChatConnection, cid) or _404())
    s.commit()


@router.post("/chat-connections/{cid}/test", dependencies=admin_only)
async def test_chat(cid: int, s: Session = Depends(get_session)):
    """Checks the bot token and stores the bot user id (used to ignore the bot's own replies)."""
    c = s.get(ChatConnection, cid) or _404()
    chat = provider_for_connection(c)
    try:
        c.bot_user_id = await chat.get_bot_user_id()
    finally:
        await chat.aclose()
    s.add(c)
    s.commit()
    return {"ok": True, "bot_user_id": c.bot_user_id}


@router.get("/gitlab-connections", response_model=list[GitLabConnectionOut])
def list_gitlab(s: Session = Depends(get_session)):
    return [_gl_out(c) for c in s.exec(select(GitLabConnection)).all()]


@router.post(
    "/gitlab-connections",
    response_model=GitLabConnectionOut,
    status_code=201,
    dependencies=admin_only,
)
def create_gitlab(body: GitLabConnectionIn, s: Session = Depends(get_session)):
    c = GitLabConnection(
        **body.model_dump(exclude={"access_token"}), access_token=encrypt(body.access_token)
    )
    s.add(c)
    s.commit()
    s.refresh(c)
    return _gl_out(c)


@router.put(
    "/gitlab-connections/{cid}", response_model=GitLabConnectionOut, dependencies=admin_only
)
def update_gitlab(cid: int, body: GitLabConnectionIn, s: Session = Depends(get_session)):
    c = s.get(GitLabConnection, cid) or _404()
    c.name, c.base_url = body.name, body.base_url
    if body.access_token:
        c.access_token = encrypt(body.access_token)
    s.add(c)
    s.commit()
    s.refresh(c)
    return _gl_out(c)


@router.post("/gitlab-connections/{cid}/test", dependencies=admin_only)
async def test_gitlab(cid: int, s: Session = Depends(get_session)):
    c = s.get(GitLabConnection, cid) or _404()
    client = GitLabClient(c.base_url, decrypt(c.access_token))
    try:
        return {"ok": True, "username": await client.current_user()}
    finally:
        await client.aclose()


@router.delete("/gitlab-connections/{cid}", status_code=204, dependencies=admin_only)
def delete_gitlab(cid: int, s: Session = Depends(get_session)):
    s.delete(s.get(GitLabConnection, cid) or _404())
    s.commit()


def _404():
    raise HTTPException(404, "Not found")
