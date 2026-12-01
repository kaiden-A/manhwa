"""Matching a reading note to a shelf title, and moving the resume point.

Rules this module owns:
- furthest chapter wins; a lower chapter never moves the bookmark backwards.
- the diary (`reading_events`) is append-only and gets a row only when the bookmark moves.
- an unmatched series is never guessed at: it goes to the inbox instead.
"""

from __future__ import annotations

import re
import unicodedata
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.models import (
    AutomationSettings,
    IngestLog,
    LibraryEntry,
    Manhwa,
    PendingReading,
    ReadingEvent,
    ReadingStatus,
    SeriesKey,
    User,
)
from app.schemas import ReadingIn
from app.services import anilist, library

SOURCE_MAX = 32


class IngestError(RuntimeError):
    """A readable failure the router turns into a 4xx response."""


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def normalize_title(value: str | None) -> str:
    """Case, accents, punctuation and a leading "the" should not decide a match."""
    text = unicodedata.normalize("NFKD", value or "")
    text = "".join(character for character in text if not unicodedata.combining(character))
    text = text.lower().replace("&", " and ")
    text = re.sub(r"[^a-z0-9]+", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text[4:] if text.startswith("the ") else text


def _manhwa_titles(manhwa: Manhwa) -> set[str]:
    titles = {manhwa.title, manhwa.title_romaji, manhwa.title_native}
    aliases = (manhwa.extra_metadata or {}).get("aliases") if isinstance(manhwa.extra_metadata, dict) else None
    if isinstance(aliases, list):
        titles.update(alias for alias in aliases if isinstance(alias, str))
    return {normalize_title(title) for title in titles if title}


def find_manhwa(session: Session, site: str, series_key: str, title: str) -> Manhwa | None:
    """Exact provider key first, then an exact normalised title. Never a fuzzy guess."""
    mapped = session.scalar(
        select(SeriesKey).where(SeriesKey.site == site, SeriesKey.series_key == series_key)
    )
    if mapped is not None:
        return session.get(Manhwa, mapped.manhwa_id)

    wanted = normalize_title(title)
    if not wanted:
        return None
    for manhwa in session.scalars(select(Manhwa)):
        if wanted in _manhwa_titles(manhwa):
            return manhwa
    return None


def remember_key(session: Session, manhwa: Manhwa, site: str, series_key: str) -> None:
    existing = session.scalar(
        select(SeriesKey).where(SeriesKey.site == site, SeriesKey.series_key == series_key)
    )
    if existing is None:
        session.add(SeriesKey(manhwa_id=manhwa.id, site=site, series_key=series_key[:200]))


def entry_for(session: Session, user: User, manhwa: Manhwa) -> LibraryEntry:
    entry = session.scalar(
        select(LibraryEntry)
        .options(selectinload(LibraryEntry.manhwa))
        .where(LibraryEntry.user_id == user.id, LibraryEntry.manhwa_id == manhwa.id)
    )
    if entry is None:
        entry = LibraryEntry(
            user_id=user.id,
            manhwa_id=manhwa.id,
            status=ReadingStatus.reading,
            last_chapter=0,
            completed_chapters=0,
        )
        session.add(entry)
        session.flush()
        entry.manhwa = manhwa
    return entry


def apply_progress(session: Session, entry: LibraryEntry, chapter: int, source: str) -> bool:
    """Move the bookmark forward only. Returns True when the diary gained a row."""
    if chapter <= (entry.last_chapter or 0):
        return False
    entry.last_chapter = chapter
    entry.last_read_at = utcnow()
    if entry.status == ReadingStatus.plan_to_read:
        entry.status = ReadingStatus.reading
    elif entry.status == ReadingStatus.completed:
        entry.status = ReadingStatus.rereading
    entry.completed_chapters = max(entry.completed_chapters or 0, chapter - 1)
    session.add(
        ReadingEvent(
            user_id=entry.user_id,
            manhwa_id=entry.manhwa_id,
            chapter=chapter,
            source=(source or "userscript")[:SOURCE_MAX],
        )
    )
    session.flush()
    return True


def _log(
    session: Session,
    user: User,
    device_id: int | None,
    payload: ReadingIn,
    status: str,
    detail: str | None = None,
) -> None:
    session.add(
        IngestLog(
            user_id=user.id,
            device_id=device_id,
            event_id=payload.event_id,
            status=status,
            detail=(detail or "")[:300] or None,
            site=payload.site[:32],
            chapter=payload.chapter,
        )
    )


def _result(
    status: str,
    message: str,
    *,
    title: str | None = None,
    chapter: int | None = None,
    entry: LibraryEntry | None = None,
) -> dict:
    return {
        "status": status,
        "message": message,
        "title": title,
        "chapter": chapter,
        "last_chapter": entry.last_chapter if entry is not None else None,
        "entry_id": entry.id if entry is not None else None,
    }


def _pending(session: Session, user: User, payload: ReadingIn) -> PendingReading:
    row = session.scalar(
        select(PendingReading).where(
            PendingReading.user_id == user.id,
            PendingReading.site == payload.site,
            PendingReading.series_key == payload.series_key,
            PendingReading.resolved_at.is_(None),
        )
    )
    if row is None:
        row = PendingReading(
            user_id=user.id,
            site=payload.site[:32],
            series_key=payload.series_key[:200],
            title=payload.title[:300],
            chapter=payload.chapter,
            event_id=payload.event_id,
        )
        session.add(row)
    elif payload.chapter > row.chapter:
        row.chapter = payload.chapter
        row.title = payload.title[:300]
    return row


async def ingest(
    session: Session,
    user: User,
    device_id: int | None,
    payload: ReadingIn,
    settings_row: AutomationSettings,
) -> dict:
    seen = session.scalar(select(IngestLog).where(IngestLog.event_id == payload.event_id))
    if seen is not None:
        return _result("duplicate", "That note was already recorded.")

    if not settings_row.tracking_enabled:
        _log(session, user, device_id, payload, "ignored", "tracking paused")
        session.commit()
        return _result("ignored", "Tracking is paused in Settings.")

    if not settings_row.sites.get(payload.site, False):
        _log(session, user, device_id, payload, "ignored", "site disabled")
        session.commit()
        return _result("ignored", f"{payload.site} is turned off in Settings.")

    source = payload.site[:SOURCE_MAX]
    manhwa = find_manhwa(session, payload.site, payload.series_key, payload.title)
    added = False

    if manhwa is None and settings_row.auto_add:
        try:
            found = await anilist.search_manhwa(payload.title)
        except anilist.AniListError:
            found = {"items": []}
        wanted = normalize_title(payload.title)
        exact = [
            item
            for item in found["items"]
            if wanted
            in {
                normalize_title(item.get("title")),
                normalize_title(item.get("title_romaji")),
                normalize_title(item.get("title_native")),
            }
        ]
        if exact:
            entry, created = library.add_tracked(session, user, exact[0])
            manhwa = entry.manhwa
            added = created

    if manhwa is None:
        _pending(session, user, payload)
        _log(session, user, device_id, payload, "pending", payload.title)
        session.commit()
        return _result("pending", "New series — add it from the review inbox.", title=payload.title)

    remember_key(session, manhwa, payload.site, payload.series_key)
    entry = entry_for(session, user, manhwa)
    moved = apply_progress(session, entry, payload.chapter, source)
    status = "added" if added else "accepted"
    detail = (
        f"{manhwa.title} · chapter {payload.chapter}"
        if moved
        else f"{manhwa.title} · kept chapter {entry.last_chapter}"
    )
    _log(session, user, device_id, payload, status, detail)
    try:
        session.commit()
    except IntegrityError:
        # Two identical retries landed together; the unique event_id settles it.
        session.rollback()
        return _result("duplicate", "That note was already recorded.")

    message = (
        f"Added {manhwa.title} at chapter {payload.chapter}."
        if added
        else f"Synced chapter {payload.chapter}."
        if moved
        else f"Kept your furthest chapter ({entry.last_chapter})."
    )
    return _result(status, message, title=manhwa.title, chapter=payload.chapter, entry=entry)


def link_pending(session: Session, pending: PendingReading, manhwa: Manhwa) -> None:
    pending.resolved_at = utcnow()
    pending.resolved_manhwa_id = manhwa.id


async def resolve_pending(
    session: Session, user: User, pending: PendingReading, entry_id: int | None = None
) -> LibraryEntry:
    if pending.resolved_at is not None:
        raise IngestError("That inbox note is already resolved.")

    if entry_id is not None:
        entry = library.get_entry(session, user, entry_id)
        manhwa = entry.manhwa
    else:
        try:
            found = await anilist.search_manhwa(pending.title)
        except anilist.AniListError as exc:
            raise IngestError(str(exc)) from exc
        items = found["items"]
        if not items:
            raise IngestError("AniList has no match for that title. Add it from Discover first.")
        wanted = normalize_title(pending.title)
        exact = [
            item
            for item in items
            if wanted
            in {
                normalize_title(item.get("title")),
                normalize_title(item.get("title_romaji")),
                normalize_title(item.get("title_native")),
            }
        ]
        if not exact:
            raise IngestError(
                "AniList has no exact match for that title. Add it from Discover, then read the chapter again."
            )
        entry, _created = library.add_tracked(session, user, exact[0])
        manhwa = entry.manhwa

    remember_key(session, manhwa, pending.site, pending.series_key)
    apply_progress(session, entry, pending.chapter, pending.site)
    link_pending(session, pending, manhwa)
    session.commit()
    session.refresh(entry)
    return entry
