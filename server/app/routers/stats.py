from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_session
from app.dependencies import current_user
from app.models import LibraryEntry, User
from app.schemas import DailyActivity, StatsOut
from app.services import library

router = APIRouter(prefix="/stats", tags=["stats"])


@router.get("", response_model=StatsOut)
def stats(
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> StatsOut:
    entries = library.counts(session, user)
    completed = session.scalar(
        select(func.coalesce(func.sum(LibraryEntry.completed_chapters), 0)).where(LibraryEntry.user_id == user.id)
    )
    return StatsOut(
        counts=entries,
        total_titles=sum(entries.values()),
        chapters_completed=int(completed or 0),
        chapters_this_week=library.chapters_in_range(session, user, 7),
        current_streak_days=library.streak_days(session, user),
        weekly_activity=[DailyActivity(**day) for day in library.weekly_activity(session, user)],
    )
