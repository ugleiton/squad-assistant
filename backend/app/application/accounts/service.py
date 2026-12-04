"""Account use cases: first admin, sign in, sessions, passwords and user management."""

import hashlib
import secrets
from datetime import datetime, timedelta

from ...domain.accounts import (
    AccountError,
    User,
    UserSession,
    check_delete,
    check_password,
    check_update,
    normalize_username,
)
from ...domain.entities import utcnow
from ...domain.enums import UserRole
from ..ports import PasswordHasher, UserRepository


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def generate_password() -> str:
    return secrets.token_urlsafe(12)


class AccountService:
    def __init__(self, repo: UserRepository, hasher: PasswordHasher, session_hours: int = 168):
        self.repo = repo
        self.hasher = hasher
        self.session_hours = session_hours

    # ---------- first admin ----------
    def ensure_first_admin(self, username: str, password: str) -> str | None:
        """Create the first admin when there are no users at all. Returns the generated password
        if none was configured. Later changes to the configuration have no effect."""
        if self.repo.count():
            return None
        generated = None if password else generate_password()
        self.repo.save(
            User(
                id=None,
                name=username,
                username=normalize_username(username),
                password_hash=self.hasher.hash(password or generated),
                role=UserRole.admin,
                must_change_password=True,
            )
        )
        return generated

    # ---------- sessions ----------
    def login(self, username: str, password: str, now: datetime | None = None) -> tuple[User, str]:
        """Returns the user and the session token, which is stored only as a hash."""
        now = now or utcnow()
        user = self.repo.find_by_username(username.strip().lower())
        if user is None:
            self.hasher.hash(password)  # same cost as a real check: do not reveal usernames
            raise AccountError("invalid_credentials")
        if not self.hasher.verify(password, user.password_hash) or not user.active:
            raise AccountError("invalid_credentials")
        self.repo.delete_expired_sessions(now)
        user.last_login_at = now
        user = self.repo.save(user)
        return user, self._open_session(user, now)

    def _open_session(self, user: User, now: datetime) -> str:
        token = secrets.token_urlsafe(32)
        expires = now + timedelta(hours=self.session_hours)
        self.repo.add_session(UserSession(_hash_token(token), user.id, expires))
        return token

    def user_for_token(self, token: str | None, now: datetime | None = None) -> User | None:
        if not token:
            return None
        session = self.repo.find_session(_hash_token(token))
        if session is None or session.is_expired(now or utcnow()):
            return None
        user = self.repo.get(session.user_id)
        return user if user and user.active else None

    def logout(self, token: str | None) -> None:
        if token:
            self.repo.delete_session(_hash_token(token))

    def change_own_password(self, user: User, current: str, new: str) -> str:
        """Ends every session of the user and returns the token of a new one."""
        if not self.hasher.verify(current, user.password_hash):
            raise AccountError("wrong_password")
        if new == current:
            raise AccountError("password_unchanged")
        self._set_password(user, new, temporary=False)
        return self._open_session(user, utcnow())

    # ---------- user management (admins) ----------
    def create(self, name: str, username: str, password: str, role: UserRole) -> User:
        username = normalize_username(username)
        check_password(password, username)
        self._check_free(username)
        return self.repo.save(
            User(
                id=None,
                name=name,
                username=username,
                password_hash=self.hasher.hash(password),
                role=role,
                must_change_password=True,
            )
        )

    def update(
        self, actor_id: int, user_id: int, name: str, username: str, role: UserRole, active: bool
    ) -> User:
        user = self._get(user_id)
        check_update(actor_id, user, role, active)
        username = normalize_username(username)
        if username != user.username:
            self._check_free(username)
        user.name, user.username, user.role, user.active = name, username, role, active
        user = self.repo.save(user)
        if not active:
            self.repo.delete_user_sessions(user_id)
        return user

    def reset_password(self, user_id: int, password: str) -> None:
        """Set a temporary password. The user is signed out and must choose a new one."""
        self._set_password(self._get(user_id), password, temporary=True)

    def recover(self, username: str) -> str:
        """Server-side recovery (command line): reactivates the user with a new password."""
        user = self.repo.find_by_username(username.strip().lower())
        if user is None:
            raise AccountError("user_not_found")
        password = generate_password()
        user.active = True
        self._set_password(user, password, temporary=True)
        return password

    def delete(self, actor_id: int, user_id: int) -> None:
        user = self._get(user_id)
        check_delete(actor_id, user)
        self.repo.delete(user_id)

    def _get(self, user_id: int) -> User:
        user = self.repo.get(user_id)
        if user is None:
            raise AccountError("user_not_found")
        return user

    def _check_free(self, username: str) -> None:
        if self.repo.find_by_username(username):
            raise AccountError("username_taken")

    def _set_password(self, user: User, password: str, temporary: bool) -> None:
        check_password(password, user.username)
        user.password_hash = self.hasher.hash(password)
        user.must_change_password = temporary
        self.repo.save(user)
        self.repo.delete_user_sessions(user.id)
