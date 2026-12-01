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


class AutomationSettingsIn(BaseModel):
    """Every field is optional: the settings page sends one change at a time."""

    tracking_enabled: bool | None = None
    auto_add: bool | None = None
    dwell_seconds: int | None = Field(default=None, ge=5, le=120)
    min_scroll_percent: int | None = Field(default=None, ge=0, le=100)
    sites: dict[str, bool] | None = None


class AutomationSettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    tracking_enabled: bool
    auto_add: bool
    dwell_seconds: int
    min_scroll_percent: int
    sites: dict[str, bool] = Field(default_factory=dict)
    config_version: int
    updated_at: datetime


class DeviceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    token_hint: str
    last_seen_at: datetime | None = None
    created_at: datetime
    revoked_at: datetime | None = None


class PairingCodeOut(BaseModel):
    code: str
    expires_at: datetime


class PairDeviceIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)
    name: str = Field(default="Browser", max_length=80)


class PairDeviceOut(BaseModel):
    token: str
    device: DeviceOut


class UserscriptConfigOut(BaseModel):
    version: int
    tracking_enabled: bool
    auto_add: bool
    dwell_seconds: int
    min_scroll_percent: int
    sites: dict[str, bool]
    owner: str
    server_time: datetime


class ReadingIn(BaseModel):
    event_id: str = Field(min_length=8, max_length=64)
    site: str = Field(min_length=1, max_length=32)
    series_key: str = Field(min_length=1, max_length=200)
    title: str = Field(min_length=1, max_length=300)
    chapter: int = Field(ge=0, le=100_000)
    page_url: str | None = Field(default=None, max_length=500)


class ReadingOut(BaseModel):
    status: str
    title: str | None = None
    chapter: int | None = None
    last_chapter: int | None = None
    entry_id: int | None = None
    message: str | None = None


class InboxItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    site: str
    series_key: str
    title: str
    chapter: int
    created_at: datetime


class InboxResolveIn(BaseModel):
    """Link to an entry already on the shelf. Omit it to let AniList find the title."""

    entry_id: int | None = None


class IngestLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: int | None = None
    event_id: str
    status: str
    detail: str | None = None
    site: str
    chapter: int | None = None
    received_at: datetime
