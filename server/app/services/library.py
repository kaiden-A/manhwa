from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import LibraryEntry, Manhwa, ReadingEvent, ReadingStatus, User
from app.schemas import EntryPatch, ProgressPatch


class LibraryError(RuntimeError):
    """A readable failure the API turns into a 4xx response."""


def owner(session: Session) -> User:
    user = session.scalar(select(User).order_by(User.id).limit(1))
    if user is None:
        user = User(email="owner@localhost", display_name="Reader")
        session.add(user)
        session.commit()
        session.refresh(user)
    return user


def _upsert_manhwa(session: Session, metadata: dict) -> Manhwa:
    # The provider may return extra display fields (e.g. country_of_origin); only real columns are stored.
    columns = {column.key for column in Manhwa.__table__.columns}
    values = {key: value for key, value in metadata.items() if key in columns}
    manhwa = session.scalar(
        select(Manhwa).where(
            Manhwa.provider == values["provider"], Manhwa.external_id == values["external_id"]
        )
    )
    if manhwa is None:
        manhwa = Manhwa(**values)
        session.add(manhwa)
        session.flush()
        return manhwa
    for field, value in values.items():
        setattr(manhwa, field, value)
    return manhwa


def add_tracked(session: Session, user: User, metadata: dict) -> tuple[LibraryEntry, bool]:
    manhwa = _upsert_manhwa(session, metadata)
    entry = session.scalar(
        select(LibraryEntry)
        .options(selectinload(LibraryEntry.manhwa))
        .where(LibraryEntry.user_id == user.id, LibraryEntry.manhwa_id == manhwa.id)
    )
    if entry is not None:
        return entry, False
    entry = LibraryEntry(user_id=user.id, manhwa_id=manhwa.id, status=ReadingStatus.plan_to_read)
    session.add(entry)
    session.commit()
    session.refresh(entry)
    return entry, True


def get_entry(session: Session, user: User, entry_id: int) -> LibraryEntry:
    entry = session.scalar(
        select(LibraryEntry)
        .options(selectinload(LibraryEntry.manhwa))
        .where(LibraryEntry.id == entry_id, LibraryEntry.user_id == user.id)
    )
    if entry is None:
        raise LibraryError("That title is not in your library.")
    return entry


def list_entries(
    session: Session, user: User, q: str | None = None, status: ReadingStatus | None = None, sort: str = "last_read"
) -> list[LibraryEntry]:
    statement = (
        select(LibraryEntry)
        .options(selectinload(LibraryEntry.manhwa))
        .join(Manhwa)
        .where(LibraryEntry.user_id == user.id)
    )
    if status is not None:
        statement = statement.where(LibraryEntry.status == status)
    if q:
        like = f"%{q.strip()}%"
        statement = statement.where(Manhwa.title.ilike(like) | Manhwa.title_romaji.ilike(like))
    order = {
        "last_read": LibraryEntry.last_read_at.desc().nulls_last(),
        "recently_added": LibraryEntry.created_at.desc(),
        "title": Manhwa.title.asc(),
        "progress": LibraryEntry.last_chapter.desc(),
    }.get(sort, LibraryEntry.last_read_at.desc().nulls_last())
    return list(session.scalars(statement.order_by(order, LibraryEntry.id.desc())))


def counts(session: Session, user: User) -> dict[str, int]:
    rows = session.execute(
        select(LibraryEntry.status, func.count()).where(LibraryEntry.user_id == user.id).group_by(LibraryEntry.status)
    ).all()
    totals = {status.value: 0 for status in ReadingStatus}
    for status, count in rows:
        totals[status.value] = count
    return totals


def _record(session: Session, entry: LibraryEntry, chapter: int, source: str) -> None:
    session.add(
        ReadingEvent(user_id=entry.user_id, manhwa_id=entry.manhwa_id, chapter=chapter, source=source)
    )


def patch_entry(session: Session, entry: LibraryEntry, patch: EntryPatch) -> LibraryEntry:
    if patch.notes is not None:
        entry.notes = patch.notes
    if patch.last_chapter is not None and patch.last_chapter != entry.last_chapter:
        _set_chapter(session, entry, patch.last_chapter, "manual")
    if patch.status is not None:
        entry.status = patch.status
        if patch.status == ReadingStatus.completed:
            total = entry.manhwa.total_chapters
            entry.completed_chapters = total if total is not None else max(entry.completed_chapters, entry.last_chapter)
            entry.last_read_at = datetime.now(timezone.utc)
    session.commit()
    session.refresh(entry)
    return entry


def update_progress(session: Session, entry: LibraryEntry, patch: ProgressPatch) -> LibraryEntry:
    _set_chapter(session, entry, patch.last_chapter, patch.source)
    session.commit()
    session.refresh(entry)
    return entry


def _set_chapter(session: Session, entry: LibraryEntry, chapter: int, source: str) -> None:
    total = entry.manhwa.total_chapters
    if total is not None and chapter > total:
        raise LibraryError(f"That title has {total} chapters.")
    if chapter == entry.last_chapter:
        return
    entry.last_chapter = chapter
    entry.last_read_at = datetime.now(timezone.utc)
    if entry.status == ReadingStatus.plan_to_read and chapter > 0:
        entry.status = ReadingStatus.reading
    entry.completed_chapters = max(entry.completed_chapters, chapter - 1)
    _record(session, entry, chapter, source)


def history(session: Session, user: User, limit: int = 30) -> list[ReadingEvent]:
    statement = (
        select(ReadingEvent)
        .options(selectinload(ReadingEvent.manhwa))
        .where(ReadingEvent.user_id == user.id)
        .order_by(ReadingEvent.created_at.desc(), ReadingEvent.id.desc())
        .limit(limit)
    )
    return list(session.scalars(statement))


def weekly_activity(session: Session, user: User) -> list[dict]:
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=6)
    rows = session.execute(
        select(ReadingEvent.created_at).where(
            ReadingEvent.user_id == user.id, ReadingEvent.created_at >= datetime.combine(start, datetime.min.time(), tzinfo=timezone.utc)
        )
    ).scalars()
    tally: dict[date, int] = {}
    for created in rows:
        day = created.astimezone(timezone.utc).date()
        tally[day] = tally.get(day, 0) + 1
    return [
        {"date": (start + timedelta(days=offset)).isoformat(), "chapter_count": tally.get(start + timedelta(days=offset), 0)}
        for offset in range(7)
    ]


def streak_days(session: Session, user: User) -> int:
    rows = session.execute(select(ReadingEvent.created_at).where(ReadingEvent.user_id == user.id)).scalars()
    days = {created.astimezone(timezone.utc).date() for created in rows}
    if not days:
        return 0
    cursor = datetime.now(timezone.utc).date()
    if cursor not in days:
        cursor -= timedelta(days=1)
    streak = 0
    while cursor in days:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def chapters_in_range(session: Session, user: User, days: int) -> int:
    since = datetime.now(timezone.utc) - timedelta(days=days)
    statement = select(func.count()).select_from(ReadingEvent).where(
        ReadingEvent.user_id == user.id, ReadingEvent.created_at >= since
    )
    return session.scalar(statement) or 0
