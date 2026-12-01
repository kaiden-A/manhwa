"""Devices, pairing codes, and the settings the userscript obeys.

The web app is the control plane: it writes one row per owner, and every browser asks for
that row on page load. Nothing is pushed into Tampermonkey, because a webpage cannot write
another extension's storage.
"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import AutomationSettings, Device, IngestLog, PairingCode, User
from app.schemas import AutomationSettingsIn
from app.services import security

DEFAULT_SITES: dict[str, bool] = {"asura": True}
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
CODE_TTL_MINUTES = 10
TOKEN_PREFIX = "msh_"


class AutomationError(RuntimeError):
    """A readable failure the router turns into a 4xx response."""


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(value: datetime | None) -> datetime | None:
    """SQLite hands back naive datetimes; compare them as UTC."""
    if value is None:
        return None
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def get_settings(session: Session, user: User) -> AutomationSettings:
    row = session.scalar(select(AutomationSettings).where(AutomationSettings.user_id == user.id))
    if row is None:
        row = AutomationSettings(user_id=user.id, sites=dict(DEFAULT_SITES))
        session.add(row)
        session.commit()
        session.refresh(row)
    # A settings row created before a site existed should still answer for it.
    if not row.sites:
        row.sites = dict(DEFAULT_SITES)
        session.commit()
        session.refresh(row)
    return row


def patch_settings(session: Session, user: User, patch: AutomationSettingsIn) -> AutomationSettings:
    row = get_settings(session, user)
    if patch.tracking_enabled is not None:
        row.tracking_enabled = patch.tracking_enabled
    if patch.auto_add is not None:
        row.auto_add = patch.auto_add
    if patch.dwell_seconds is not None:
        row.dwell_seconds = patch.dwell_seconds
    if patch.min_scroll_percent is not None:
        row.min_scroll_percent = patch.min_scroll_percent
    if patch.sites is not None:
        row.sites = {key: bool(value) for key, value in patch.sites.items()}
    # The version is how a browser knows its cached copy is stale, without a second request.
    row.config_version = (row.config_version or 1) + 1
    session.commit()
    session.refresh(row)
    return row


def _random_code() -> str:
    return "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))


def format_code(code: str) -> str:
    return f"{code[:3]}-{code[3:]}" if len(code) == 6 else code


def normalize_code(code: str) -> str:
    return "".join(character for character in code.upper() if character.isalnum())


def create_pairing_code(session: Session, user: User) -> PairingCode:
    now = utcnow()
    # Opportunistic cleanup: expired or used codes have no value.
    session.execute(
        delete(PairingCode).where(
            PairingCode.user_id == user.id,
            (PairingCode.expires_at < now) | (PairingCode.used_at.is_not(None)),
        )
    )
    for _ in range(5):
        code = _random_code()
        if session.scalar(select(PairingCode).where(PairingCode.code == code)) is None:
            break
    else:  # pragma: no cover - six characters from 32 symbols make collisions vanishingly rare
        raise AutomationError("Could not create a pairing code. Try again.")
    row = PairingCode(user_id=user.id, code=code, expires_at=now + timedelta(minutes=CODE_TTL_MINUTES))
    session.add(row)
    session.commit()
    session.refresh(row)
    return row


def pair_device(session: Session, code: str, name: str) -> tuple[str, Device]:
    normalized = normalize_code(code)
    now = utcnow()
    row = session.scalar(select(PairingCode).where(PairingCode.code == normalized))
    if row is None or row.used_at is not None:
        raise AutomationError("That setup code is not valid. Generate a fresh one in Settings.")
    if (as_utc(row.expires_at) or now) < now:
        raise AutomationError("That setup code has expired. Generate a fresh one in Settings.")

    token = TOKEN_PREFIX + secrets.token_urlsafe(32)
    device = Device(
        user_id=row.user_id,
        name=(name.strip() or "Browser")[:80],
        token_hash=security.token_hash(token),
        token_hint=token[:13],
        last_seen_at=now,
    )
    row.used_at = now
    session.add(device)
    session.commit()
    session.refresh(device)
    return token, device


def list_devices(session: Session, user: User) -> list[Device]:
    return list(
        session.scalars(
            select(Device)
            .where(Device.user_id == user.id, Device.revoked_at.is_(None))
            .order_by(Device.created_at.desc())
        )
    )


def revoke_device(session: Session, user: User, device_id: int) -> Device:
    device = session.scalar(select(Device).where(Device.id == device_id, Device.user_id == user.id))
    if device is None:
        raise AutomationError("That browser is not connected.")
    if device.revoked_at is None:
        device.revoked_at = utcnow()
        session.commit()
        session.refresh(device)
    return device


def resolve_device(session: Session, token: str | None) -> Device | None:
    if not token:
        return None
    device = session.scalar(
        select(Device).where(
            Device.token_hash == security.token_hash(token),
            Device.revoked_at.is_(None),
        )
    )
    if device is None:
        return None
    # A write per config fetch is wasteful; one touch a minute is enough for "last seen".
    now = utcnow()
    last_seen = as_utc(device.last_seen_at)
    if last_seen is None or (now - last_seen).total_seconds() > 60:
        device.last_seen_at = now
        session.commit()
    return device


def recent_activity(session: Session, user: User, limit: int = 8) -> list[IngestLog]:
    return list(
        session.scalars(
            select(IngestLog)
            .where(IngestLog.user_id == user.id)
            .order_by(IngestLog.received_at.desc(), IngestLog.id.desc())
            .limit(limit)
        )
    )
