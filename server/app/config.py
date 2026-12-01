from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"


class Settings(BaseSettings):
    """Server configuration. Real values go in server/.env, which is gitignored."""

    app_name: str = "Manhwa Shelf API"
    app_env: str = "dev"
    database_url: str = f"sqlite:///{(DATA_DIR / 'manhwa.db').as_posix()}"
    owner_email: str | None = None
    owner_name: str = "Reader"
    email: str | None = None
    password: str | None = None
    session_ttl_days: int = 30
    max_failed_attempts: int = 5
    lockout_minutes: int = 15
    password_min_length: int = 8
    cookie_name: str = "manhwa_session"
    cookie_secure: bool = False
    anilist_url: str = "https://graphql.anilist.co"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def sqlalchemy_url(self) -> str:
        """SQLAlchemy needs a driver in the URL; a plain Neon connection string does not have one."""
        url = self.database_url
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+psycopg://", 1)
        return url

    @property
    def is_postgres(self) -> bool:
        return self.sqlalchemy_url.startswith("postgresql")

    @property
    def primary_email(self) -> str:
        return self.owner_email or self.email or "owner@localhost"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
DATA_DIR.mkdir(parents=True, exist_ok=True)
