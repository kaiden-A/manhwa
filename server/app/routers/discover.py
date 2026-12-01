from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_session
from app.models import User
from app.schemas import AddTrackedIn, LibraryEntryOut, ManhwaOut
from app.services import anilist, library
from app.services.library import LibraryError
from app.services.library import LibraryError

router = APIRouter(prefix="/discover", tags=["discover"])


def current_user(session: Session = Depends(get_session)) -> User:
    return library.owner(session)


@router.get("/search")
async def search(q: str = Query(min_length=1, max_length=120), page: int = Query(default=1, ge=1)) -> dict:
    try:
        result = await anilist.search_manhwa(q.strip(), page)
    except anilist.AniListError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return result


@router.post("/add", status_code=201)
async def add(
    body: AddTrackedIn,
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> dict:
    if body.provider != "anilist":
        raise HTTPException(status_code=400, detail=f"Provider '{body.provider}' is not supported yet.")
    try:
        if body.metadata is not None:
            metadata = {
                "provider": "anilist",
                **body.metadata.model_dump(),
            }
        else:
            metadata = await anilist.get_by_id(body.external_id)
    except anilist.AniListError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    entry, created = library.add_tracked(session, user, metadata)
    return {
        "created": created,
        "entry": LibraryEntryOut.model_validate(entry).model_dump(mode="json"),
    }


@router.get("/preview/{external_id}")
async def preview(external_id: str) -> ManhwaOut:
    try:
        metadata = await anilist.get_by_id(external_id)
    except anilist.AniListError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return ManhwaOut(**metadata)
