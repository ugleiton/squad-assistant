from datetime import timedelta

import pytest

from app.application.accounts.service import AccountService
from app.application.accounts.throttle import LoginThrottle
from app.domain.accounts import AccountError
from app.domain.entities import utcnow
from app.domain.enums import UserRole
from tests.fakes import FakeHasher, FakeUserRepository


@pytest.fixture
def service():
    return AccountService(FakeUserRepository(), FakeHasher(), session_hours=1)


def test_first_admin_is_created_only_once(service):
    assert service.ensure_first_admin("Admin", "from-docker") is None
    user, _ = service.login("admin", "from-docker")
    assert user.role == UserRole.admin and user.must_change_password
    service.ensure_first_admin("other", "changed-later")
    assert [u.username for u in service.repo.list_users()] == ["admin"]


def test_first_admin_without_password_gets_a_random_one(service):
    password = service.ensure_first_admin("admin", "")
    assert password and service.login("admin", password)


def test_session_expires(service):
    service.ensure_first_admin("admin", "from-docker")
    now = utcnow()
    _, token = service.login("admin", "from-docker", now)
    assert service.user_for_token(token, now + timedelta(minutes=59)).username == "admin"
    assert service.user_for_token(token, now + timedelta(minutes=60)) is None
    assert service.user_for_token("forged") is None


def test_changing_password_ends_other_sessions(service):
    service.ensure_first_admin("admin", "from-docker")
    user, old = service.login("admin", "from-docker")
    with pytest.raises(AccountError, match="wrong_password"):
        service.change_own_password(user, "guess", "new-password")
    with pytest.raises(AccountError, match="password_unchanged"):
        service.change_own_password(user, "from-docker", "from-docker")
    new = service.change_own_password(user, "from-docker", "new-password")
    assert service.user_for_token(old) is None
    assert not service.user_for_token(new).must_change_password


def test_username_is_unique_ignoring_case(service):
    service.create("Ana", "ana", "temporary-1", UserRole.editor)
    with pytest.raises(AccountError, match="username_taken"):
        service.create("Ana 2", "ANA", "temporary-1", UserRole.editor)


def test_throttle_blocks_then_recovers():
    now = [0.0]
    throttle = LoginThrottle(max_attempts=2, window_seconds=60, clock=lambda: now[0])
    assert throttle.attempt("a") and throttle.attempt("a")
    assert not throttle.attempt("a")
    assert throttle.attempt("b")
    now[0] = 61
    assert throttle.attempt("a")
    throttle.reset("a")
    assert throttle.attempt("a") and throttle.attempt("a")
