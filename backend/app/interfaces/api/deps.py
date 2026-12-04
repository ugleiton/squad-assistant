from fastapi import Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlmodel import Session

from ...domain.accounts import AccountError, User
from ...infrastructure import container
from ...infrastructure.persistence.db import get_session

SESSION_COOKIE = "squad_session"

_STATUS = {
    "invalid_credentials": 401,
    "too_many_attempts": 429,
    "user_not_found": 404,
    "username_taken": 409,
    "cannot_change_own_access": 409,
    "cannot_delete_self": 409,
}


def account_error_handler(request: Request, exc: AccountError) -> JSONResponse:
    return JSONResponse({"detail": {"code": exc.code}}, _STATUS.get(exc.code, 422))


def signed_in_user(request: Request, s: Session = Depends(get_session)) -> User:
    """Any signed in user, even one who still has to replace a temporary password."""
    user = container.account_service(s).user_for_token(request.cookies.get(SESSION_COOKIE))
    if user is None:
        raise HTTPException(401, {"code": "not_authenticated"})
    return user


def require_user(user: User = Depends(signed_in_user)) -> User:
    if user.must_change_password:
        raise HTTPException(403, {"code": "password_change_required"})
    return user


def require_admin(user: User = Depends(require_user)) -> User:
    if not user.is_admin:
        raise HTTPException(403, {"code": "admin_required"})
    return user
