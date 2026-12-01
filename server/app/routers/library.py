from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_session
from app.models import ReadingStatus, User
from app.schemas import (
    EntryPatch,
    LibraryEntryOut,
    LibraryListOut,
    ProgressPatch,
    ReadingEventOut,
    SortKey,
)
from app.services import library
from app.services.library import LibraryError

router = APIRouter(prefix="/library", tags=["library"])


def current_user(session: Session = Depends(get_session)) -> User:
    return library.owner(session)


@router.get("", response_model=LibraryListOut)
def list_library(
    q: str | None = Query(default=None, max_length=120),
    status: ReadingStatus | None = None,
    sort: SortKey = SortKey.last_read,
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> LibraryListOut:
    entries = library.list_entries(session, user, q=q, status=status, sort=sort.value)
    return LibraryListOut(
        items=[LibraryEntryOut.model_validate(entry) for entry in entries],
        total=len(entries),
        counts=library.counts(session, user),
    )


@router.get("/history", response_model=list[ReadingEventOut])
def reading_history(
    limit: int = Query(default=30, ge=1, le=200),
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> list[ReadingEventOut]:
    return [ReadingEventOut.model_validate(event) for event in library.history(session, user, limit)]


@router.get("/{entry_id}", response_model=LibraryEntryOut)
def get_one(
    entry_id: int,
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> LibraryEntryOut:
    try:
        return LibraryEntryOut.model_validate(library.get_entry(session, user, entry_id))
    except LibraryError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.patch("/{entry_id}", response_model=LibraryEntryOut)
def patch(
    entry_id: int,
    body: EntryPatch,
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> LibraryEntryOut:
    try:
        entry = library.get_entry(session, user, entry_id)
        return LibraryEntryOut.model_validate(library.patch_entry(session, entry, body))
    except LibraryError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.patch("/{entry_id}/progress", response_model=LibraryEntryOut)
def progress(
    entry_id: int,
    body: ProgressPatch,
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> LibraryEntryOut:
    try:
        entry = library.get_entry(session, user, entry_id)
        return LibraryEntryOut.model_validate(library.update_progress(session, entry, body))
    except LibraryError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
