"""Accounts that can sign in to the admin UI, and the rules that protect them.

Not to be confused with `Member`, a person of a squad who is mentioned in the chat."""

import re
from dataclasses import dataclass, field
from datetime import datetime

from .entities import utcnow
from .enums import UserRole

MIN_PASSWORD_LENGTH = 10
MAX_PASSWORD_LENGTH = 128
_USERNAME = re.compile(r"[a-z0-9][a-z0-9._@+-]{1,63}")


class AccountError(Exception):
    """A broken account rule. `code` is stable and translated by the UI."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass
class User:
    id: int | None
    name: str
    username: str
    password_hash: str
    role: UserRole = UserRole.editor
    active: bool = True
    # Set when someone else chose the password: only the owner should know it.
    must_change_password: bool = False
    created_at: datetime = field(default_factory=utcnow)
    last_login_at: datetime | None = None

    @property
    def is_admin(self) -> bool:
        return self.role == UserRole.admin


@dataclass
class UserSession:
    token_hash: str
    user_id: int
    expires_at: datetime

    def is_expired(self, now: datetime) -> bool:
        return now >= self.expires_at


def normalize_username(username: str) -> str:
    value = username.strip().lower()
    if not _USERNAME.fullmatch(value):
        raise AccountError("invalid_username")
    return value


def check_password(password: str, username: str) -> None:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise AccountError("password_too_short")
    if len(password) > MAX_PASSWORD_LENGTH:
        raise AccountError("password_too_long")
    if password.lower() == username.lower():
        raise AccountError("password_is_username")


def check_update(actor_id: int, target: User, role: UserRole, active: bool) -> None:
    """Admins cannot demote or disable themselves, so at least one admin always remains."""
    if actor_id == target.id and (role != target.role or not active):
        raise AccountError("cannot_change_own_access")


def check_delete(actor_id: int, target: User) -> None:
    if actor_id == target.id:
        raise AccountError("cannot_delete_self")
