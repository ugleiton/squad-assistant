from fastapi import APIRouter, Depends, Request, Response
from sqlmodel import Session

from ...application.accounts.throttle import LoginThrottle
from ...domain.accounts import AccountError, User
from ...infrastructure import container
from ...infrastructure.config import get_settings
from ...infrastructure.persistence.db import get_session
from .deps import SESSION_COOKIE, signed_in_user
from .schemas import LoginIn, PasswordChangeIn, UserOut

router = APIRouter(prefix="/auth", tags=["auth"])
throttle = LoginThrottle()


def _set_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=settings.session_hours * 3600,
        httponly=True,
        samesite="strict",
        secure=settings.public_url.startswith("https://"),
    )


@router.post("/login", response_model=UserOut)
def login(body: LoginIn, request: Request, response: Response, s: Session = Depends(get_session)):
    client = request.client.host if request.client else ""
    key = f"{client}|{body.username.strip().lower()}"
    if not throttle.attempt(key):
        raise AccountError("too_many_attempts")
    user, token = container.account_service(s).login(body.username, body.password)
    throttle.reset(key)
    _set_cookie(response, token)
    return user


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, s: Session = Depends(get_session)):
    container.account_service(s).logout(request.cookies.get(SESSION_COOKIE))
    response.delete_cookie(SESSION_COOKIE)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(signed_in_user)):
    return user


@router.post("/password", response_model=UserOut)
def change_password(
    body: PasswordChangeIn,
    response: Response,
    user: User = Depends(signed_in_user),
    s: Session = Depends(get_session),
):
    """Signs out the user's other sessions."""
    token = container.account_service(s).change_own_password(
        user, body.current_password, body.new_password
    )
    _set_cookie(response, token)
    return user
