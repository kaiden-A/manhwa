from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import LoginSession, User
from app.services import security


class AuthError(RuntimeError):
    """A readable login failure. The router turns it into a 401."""


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def normalize_email(email: str) -> str:
    return email.strip().lower()


def find_user(session: Session, email: str) -> User | None:
    return session.scalar(select(User).where(User.email == normalize_email(email)))


def _lock_minutes_left(user: User, now: datetime) -> int:
    if not user.locked_until:
        return 0
    locked = user.locked_until if user.locked_until.tzinfo else user.locked_until.replace(tzinfo=timezone.utc)
    return max(0, int((locked - now).total_seconds() // 60) + 1)


def authenticate(session: Session, email: str, password: str) -> User:
    user = find_user(session, email)
    if user is None:
        # Pay the hashing cost anyway, so response time does not reveal whether the email exists.
        security.verify_password(security.DUMMY_HASH, password)
        raise AuthError("Email or password is incorrect.")

    now = utcnow()
    if user.locked_until and _lock_minutes_left(user, now) > 0:
        raise AuthError(f"Too many attempts. Try again in {_lock_minutes_left(user, now)} minutes.")

    if not user.password_hash:
        raise AuthError("This account has no password yet. Run the setup command.")

    if not security.verify_password(user.password_hash, password):
        user.failed_attempts = (user.failed_attempts or 0) + 1
        if user.failed_attempts >= settings.max_failed_attempts:
            user.locked_until = now + timedelta(minutes=settings.lockout_minutes)
            user.failed_attempts = 0
        session.commit()
        raise AuthError("Email or password is incorrect.")

    user.failed_attempts = 0
    user.locked_until = None
    user.last_login_at = now
    if security.needs_rehash(user.password_hash):
        user.password_hash = security.hash_password(password)
    session.commit()
    return user


def create_session(session: Session, user: User, user_agent: str | None) -> str:
    token = security.new_session_token()
    now = utcnow()
    # Opportunistic cleanup: no scheduler needed.
    session.execute(
        delete(LoginSession).where(
            LoginSession.user_id == user.id,
            (LoginSession.expires_at < now) | (LoginSession.revoked_at.is_not(None)),
        )
    )
    session.add(
        LoginSession(
            user_id=user.id,
            token_hash=security.token_hash(token),
            user_agent=(user_agent or "")[:255] or None,
            expires_at=now + timedelta(days=settings.session_ttl_days),
        )
    )
    session.commit()
    return token


def resolve_session(session: Session, token: str | None) -> User | None:
    if not token:
        return None
    now = utcnow()
    row = session.scalar(
        select(LoginSession)
        .where(
            LoginSession.token_hash == security.token_hash(token),
            LoginSession.revoked_at.is_(None),
            LoginSession.expires_at > now,
        )
        .order_by(LoginSession.id.desc())
        .limit(1)
    )
    if row is None:
        return None
    return session.get(User, row.user_id)


def revoke_session(session: Session, token: str | None) -> None:
    if not token:
        return
    row = session.scalar(select(LoginSession).where(LoginSession.token_hash == security.token_hash(token)))
    if row is not None and row.revoked_at is None:
        row.revoked_at = utcnow()
        session.commit()


def revoke_all_sessions(session: Session, user_id: int) -> None:
    now = utcnow()
    for row in session.scalars(
        select(LoginSession).where(LoginSession.user_id == user_id, LoginSession.revoked_at.is_(None))
    ):
        row.revoked_at = now
    session.commit()


def set_password(session: Session, user: User, password: str) -> None:
    if len(password) < settings.password_min_length:
        raise AuthError(f"Use at least {settings.password_min_length} characters.")
    user.password_hash = security.hash_password(password)
    user.failed_attempts = 0
    user.locked_until = None
    session.commit()
