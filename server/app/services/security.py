"""Password hashing and session tokens.

Argon2id is deliberately slow and memory-hard, so a stolen hash is expensive to crack.
Session tokens are random and stored only as a SHA-256 hash: a leaked database cannot be replayed.
"""

from __future__ import annotations

import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

# time_cost=3, memory_cost=64 MiB, parallelism=4: the OWASP baseline for Argon2id.
_hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)

# A fixed hash used when the email does not exist, so a wrong email costs the same time as a wrong password.
DUMMY_HASH = _hasher.hash("timing-only-not-a-real-password")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    if not password_hash:
        return False
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    try:
        return _hasher.check_needs_rehash(password_hash)
    except InvalidHashError:
        return True


def new_session_token() -> str:
    return secrets.token_urlsafe(32)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
