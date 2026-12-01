from __future__ import annotations

import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_session
from app.dependencies import current_device, current_user
from app.models import Device, IngestLog, PendingReading, User
from app.schemas import (
    AutomationSettingsIn,
    AutomationSettingsOut,
    DeviceOut,
    InboxItemOut,
    InboxResolveIn,
    IngestLogOut,
    LibraryEntryOut,
    PairDeviceIn,
    PairDeviceOut,
    PairingCodeOut,
    ReadingIn,
    ReadingOut,
    UserscriptConfigOut,
)
from app.services import automation, ingest
from app.services.automation import AutomationError
from app.services.ingest import IngestError
from app.services.library import LibraryError

router = APIRouter(tags=["automation"])


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


@router.get("/settings", response_model=AutomationSettingsOut)
def read_settings(
    session: Session = Depends(get_session), user: User = Depends(current_user)
) -> AutomationSettingsOut:
    return AutomationSettingsOut.model_validate(automation.get_settings(session, user))


@router.patch("/settings", response_model=AutomationSettingsOut)
def write_settings(
    body: AutomationSettingsIn,
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> AutomationSettingsOut:
    row = automation.patch_settings(session, user, body)
    return AutomationSettingsOut.model_validate(row)


@router.get("/devices", response_model=list[DeviceOut])
def devices(
    session: Session = Depends(get_session), user: User = Depends(current_user)
) -> list[DeviceOut]:
    return [DeviceOut.model_validate(device) for device in automation.list_devices(session, user)]


@router.post("/devices/pairing-code", response_model=PairingCodeOut)
def pairing_code(
    session: Session = Depends(get_session), user: User = Depends(current_user)
) -> PairingCodeOut:
    row = automation.create_pairing_code(session, user)
    return PairingCodeOut(
        code=automation.format_code(row.code),
        expires_at=automation.as_utc(row.expires_at) or utcnow(),
    )


@router.post("/devices/pair", response_model=PairDeviceOut, status_code=201)
def pair(body: PairDeviceIn, session: Session = Depends(get_session)) -> PairDeviceOut:
    try:
        token, device = automation.pair_device(session, body.code, body.name)
    except AutomationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return PairDeviceOut(token=token, device=DeviceOut.model_validate(device))


@router.delete("/devices/{device_id}")
def revoke(
    device_id: int, session: Session = Depends(get_session), user: User = Depends(current_user)
) -> dict:
    try:
        automation.revoke_device(session, user, device_id)
    except AutomationError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"ok": True}


@router.post("/devices/test")
def test_note(
    device: Device = Depends(current_device), session: Session = Depends(get_session)
) -> dict:
    session.add(
        IngestLog(
            user_id=device.user_id,
            device_id=device.id,
            event_id=f"test-{secrets.token_hex(12)}",
            status="test",
            detail=f"test note from {device.name}"[:300],
            site="test",
        )
    )
    session.commit()
    return {"ok": True, "device": device.name, "server_time": utcnow()}


@router.get("/userscript/config", response_model=UserscriptConfigOut)
def userscript_config(
    device: Device = Depends(current_device), session: Session = Depends(get_session)
) -> UserscriptConfigOut:
    user = session.get(User, device.user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="This browser is no longer connected.")
    row = automation.get_settings(session, user)
    return UserscriptConfigOut(
        version=row.config_version,
        tracking_enabled=row.tracking_enabled,
        auto_add=row.auto_add,
        dwell_seconds=row.dwell_seconds,
        min_scroll_percent=row.min_scroll_percent,
        sites={key: bool(value) for key, value in (row.sites or {}).items()},
        owner=user.display_name,
        server_time=utcnow(),
    )


@router.post("/reading", response_model=ReadingOut)
async def reading(
    body: ReadingIn,
    device: Device = Depends(current_device),
    session: Session = Depends(get_session),
) -> ReadingOut:
    user = session.get(User, device.user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="This browser is no longer connected.")
    settings_row = automation.get_settings(session, user)
    result = await ingest.ingest(session, user, device.id, body, settings_row)
    return ReadingOut(**result)


@router.get("/inbox", response_model=list[InboxItemOut])
def inbox(
    session: Session = Depends(get_session), user: User = Depends(current_user)
) -> list[InboxItemOut]:
    rows = session.scalars(
        select(PendingReading)
        .where(PendingReading.user_id == user.id, PendingReading.resolved_at.is_(None))
        .order_by(PendingReading.created_at.desc(), PendingReading.id.desc())
    )
    return [InboxItemOut.model_validate(row) for row in rows]


@router.post("/inbox/{pending_id}/add", response_model=LibraryEntryOut)
async def inbox_add(
    pending_id: int,
    body: InboxResolveIn | None = None,
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> LibraryEntryOut:
    row = session.scalar(
        select(PendingReading).where(PendingReading.id == pending_id, PendingReading.user_id == user.id)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="That inbox note does not exist.")
    try:
        entry = await ingest.resolve_pending(session, user, row, body.entry_id if body else None)
    except LibraryError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except IngestError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return LibraryEntryOut.model_validate(entry)


@router.delete("/inbox/{pending_id}")
def inbox_dismiss(
    pending_id: int, session: Session = Depends(get_session), user: User = Depends(current_user)
) -> dict:
    row = session.scalar(
        select(PendingReading).where(PendingReading.id == pending_id, PendingReading.user_id == user.id)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="That inbox note does not exist.")
    if row.resolved_at is None:
        row.resolved_at = utcnow()
        session.commit()
    return {"ok": True}


@router.get("/automation/activity", response_model=list[IngestLogOut])
def activity(
    limit: int = Query(default=8, ge=1, le=50),
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> list[IngestLogOut]:
    return [
        IngestLogOut.model_validate(row)
        for row in automation.recent_activity(session, user, limit)
    ]
