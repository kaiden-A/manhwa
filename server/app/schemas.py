from datetime import datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field

from app.models import PublicationStatus, ReadingStatus


class SortKey(str, Enum):
    last_read = "last_read"
    recently_added = "recently_added"
    title = "title"
    progress = "progress"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    display_name: str
    last_login_at: datetime | None = None


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=200)


class ManhwaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    provider: str
    external_id: str
    title: str
    title_romaji: str | None = None
    title_native: str | None = None
    cover_url: str | None = None
    description: str | None = None
    genres: list[str] = Field(default_factory=list)
    publication_status: PublicationStatus
    total_chapters: int | None = None
    average_score: int | None = None

    @property
    def alt_titles(self) -> list[str]:
        return [t for t in (self.title_romaji, self.title_native) if t and t != self.title]


class LibraryEntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    manhwa: ManhwaOut
    status: ReadingStatus
    last_chapter: int
    completed_chapters: int
    last_read_at: datetime | None = None
    created_at: datetime
    updated_at: datetime


class LibraryListOut(BaseModel):
    items: list[LibraryEntryOut]
    total: int
    counts: dict[str, int]


class ManhwaMetaIn(BaseModel):
    """Metadata already verified by search, so adding does not spend a second AniList request."""

    external_id: str = Field(min_length=1, max_length=64)
    title: str = Field(min_length=1, max_length=300)
    title_romaji: str | None = None
    title_native: str | None = None
    cover_url: str | None = None
    description: str | None = None
    genres: list[str] = Field(default_factory=list)
    publication_status: PublicationStatus = PublicationStatus.unknown
    total_chapters: int | None = Field(default=None, ge=0, le=10_000)
    average_score: int | None = Field(default=None, ge=0, le=100)


class AddTrackedIn(BaseModel):
    external_id: str = Field(min_length=1, max_length=64)
    provider: str = "anilist"
    metadata: ManhwaMetaIn | None = None


class EntryPatch(BaseModel):
    """Every field is optional: send only what changed."""

    status: ReadingStatus | None = None
    last_chapter: int | None = Field(default=None, ge=0, le=10_000)
    notes: str | None = Field(default=None, max_length=4_000)


class ProgressPatch(BaseModel):
    last_chapter: int = Field(ge=0, le=10_000)
    source: str = Field(default="manual", max_length=32)


class ReadingEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    chapter: int
    source: str
    created_at: datetime
    manhwa: ManhwaOut


class DailyActivity(BaseModel):
    date: str
    chapter_count: int


class StatsOut(BaseModel):
    counts: dict[str, int]
    total_titles: int
    chapters_completed: int
    chapters_this_week: int
    current_streak_days: int
    weekly_activity: list[DailyActivity]
