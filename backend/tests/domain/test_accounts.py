import pytest

from app.domain.accounts import (
    AccountError,
    User,
    check_delete,
    check_password,
    check_update,
    normalize_username,
)
from app.domain.enums import UserRole

ANA = User(1, "Ana", "ana", "hash", UserRole.admin)


def test_username_is_normalized():
    assert normalize_username("  Ana.Silva@Example.com ") == "ana.silva@example.com"


@pytest.mark.parametrize("value", ["", "a", "ana silva", "-ana", "a" * 65])
def test_invalid_usernames(value):
    with pytest.raises(AccountError, match="invalid_username"):
        normalize_username(value)


@pytest.mark.parametrize(
    ("password", "code"),
    [
        ("123456789", "password_too_short"),
        ("x" * 129, "password_too_long"),
        ("Ana.Silva.1", "password_is_username"),
    ],
)
def test_password_policy(password, code):
    with pytest.raises(AccountError, match=code):
        check_password(password, "ana.silva.1")


def test_admin_keeps_own_access():
    check_update(1, ANA, UserRole.admin, active=True)
    check_update(2, ANA, UserRole.editor, active=False)
    check_delete(2, ANA)
    for role, active in ((UserRole.editor, True), (UserRole.admin, False)):
        with pytest.raises(AccountError, match="cannot_change_own_access"):
            check_update(1, ANA, role, active)
    with pytest.raises(AccountError, match="cannot_delete_self"):
        check_delete(1, ANA)
