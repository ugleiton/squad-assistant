from fastapi import APIRouter, Depends
from sqlmodel import Session

from ...domain.accounts import User
from ...infrastructure import container
from ...infrastructure.persistence.db import get_session
from .deps import require_admin
from .schemas import PasswordResetIn, UserCreateIn, UserOut, UserUpdateIn

router = APIRouter(prefix="/users", tags=["users"], dependencies=[Depends(require_admin)])


@router.get("", response_model=list[UserOut])
def list_users(s: Session = Depends(get_session)):
    return container.account_service(s).repo.list_users()


@router.post("", response_model=UserOut, status_code=201)
def create_user(body: UserCreateIn, s: Session = Depends(get_session)):
    """The password is temporary: the user must choose another one at the first sign in."""
    return container.account_service(s).create(body.name, body.username, body.password, body.role)


@router.put("/{uid}", response_model=UserOut)
def update_user(
    uid: int,
    body: UserUpdateIn,
    actor: User = Depends(require_admin),
    s: Session = Depends(get_session),
):
    return container.account_service(s).update(
        actor.id, uid, body.name, body.username, body.role, body.active
    )


@router.post("/{uid}/reset-password", status_code=204)
def reset_password(uid: int, body: PasswordResetIn, s: Session = Depends(get_session)):
    container.account_service(s).reset_password(uid, body.password)


@router.delete("/{uid}", status_code=204)
def delete_user(uid: int, actor: User = Depends(require_admin), s: Session = Depends(get_session)):
    container.account_service(s).delete(actor.id, uid)
