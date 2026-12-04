"""Encryption of secrets stored in the database (bot tokens, GitLab tokens, webhook URLs) and
hashing of user passwords."""

import base64
import hashlib
import hmac
import os

from cryptography.fernet import Fernet, InvalidToken

from .config import get_settings


def _fernet() -> Fernet | None:
    key = get_settings().secret_key
    return Fernet(key.encode()) if key else None


def encrypt(value: str | None) -> str | None:
    """Encrypt a secret for storage. Without SQUAD_SECRET_KEY values are stored as-is (dev only)."""
    if value is None:
        return None
    f = _fernet()
    return f"enc:{f.encrypt(value.encode()).decode()}" if f else value


def decrypt(value: str | None) -> str | None:
    if value is None or not value.startswith("enc:"):
        return value
    f = _fernet()
    if f is None:
        raise RuntimeError("SQUAD_SECRET_KEY is required to read encrypted secrets")
    try:
        return f.decrypt(value[4:].encode()).decode()
    except InvalidToken as exc:  # pragma: no cover
        raise RuntimeError("Could not decrypt secret: wrong SQUAD_SECRET_KEY?") from exc


class ScryptPasswordHasher:
    """Format: scrypt$n$r$p$salt$hash. Parameters are stored so they can be raised later."""

    N, R, P = 2**14, 8, 5

    @staticmethod
    def _derive(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
        return hashlib.scrypt(password.encode(), salt=salt, n=n, r=r, p=p, dklen=32)

    def hash(self, password: str) -> str:
        salt = os.urandom(16)
        key = self._derive(password, salt, self.N, self.R, self.P)
        encoded = (base64.b64encode(x).decode() for x in (salt, key))
        return "$".join(["scrypt", str(self.N), str(self.R), str(self.P), *encoded])

    def verify(self, password: str, password_hash: str) -> bool:
        _, n, r, p, salt, key = password_hash.split("$")
        derived = self._derive(password, base64.b64decode(salt), int(n), int(r), int(p))
        return hmac.compare_digest(derived, base64.b64decode(key))
