from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, select, text

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import User
from app.routers import auth, automation, discover, library, stats
from app.services import security


def ensure_auth_columns() -> None:
    """create_all does not alter existing tables. Add the login columns to a database created before login existed."""
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return
    columns = {column["name"] for column in inspector.get_columns("users")}
    timestamp = "TIMESTAMP WITH TIME ZONE" if engine.dialect.name == "postgresql" else "TIMESTAMP"
    statements: list[str] = []
    if "password_hash" not in columns:
        statements.append("ALTER TABLE users ADD COLUMN password_hash VARCHAR(255)")
    if "failed_attempts" not in columns:
        statements.append("ALTER TABLE users ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0")
    if "locked_until" not in columns:
        statements.append(f"ALTER TABLE users ADD COLUMN locked_until {timestamp}")
    if "last_login_at" not in columns:
        statements.append(f"ALTER TABLE users ADD COLUMN last_login_at {timestamp}")
    if statements:
        with engine.begin() as connection:
            for statement in statements:
                connection.execute(text(statement))


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_auth_columns()
    with SessionLocal() as session:
        user = session.scalar(select(User).order_by(User.id).limit(1))
        if user is None:
            user = User(email=settings.primary_email, display_name=settings.owner_name)
            session.add(user)
            session.commit()
            session.refresh(user)
        # First run only: the password in server/.env becomes a hash. Remove PASSWORD from .env afterwards.
        if settings.password and not user.password_hash:
            user.password_hash = security.hash_password(settings.password)
            session.commit()
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(automation.router, prefix="/api")
app.include_router(discover.router, prefix="/api")
app.include_router(library.router, prefix="/api")
app.include_router(stats.router, prefix="/api")


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok"}
