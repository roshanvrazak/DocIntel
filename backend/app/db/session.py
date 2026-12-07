import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession


DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://docintel:docintel@localhost:5432/docintel")
DEBUG_DB = os.getenv("DEBUG_DB", "False").lower() == "true"

# SQLAlchemy 2.1 defaults the bare "postgresql://" dialect to psycopg (v3),
# but this project ships psycopg2 for sync use. Make both drivers explicit so
# the same DATABASE_URL works for the async API and the sync Celery worker.
def _with_driver(url: str, driver: str) -> str:
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return url.replace(prefix, f"postgresql+{driver}://", 1)
    # Also handle a URL that already specifies another driver.
    for existing in ("+asyncpg", "+psycopg", "+psycopg2"):
        if existing in url:
            return url.replace(existing, f"+{driver}", 1)
    return url


ASYNC_DATABASE_URL = _with_driver(DATABASE_URL, "asyncpg")
SYNC_DATABASE_URL = _with_driver(DATABASE_URL, "psycopg2")

engine = create_async_engine(ASYNC_DATABASE_URL, echo=DEBUG_DB)
async_session = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def get_session() -> AsyncSession:
    async with async_session() as session:
        yield session

# Synchronous engine for Celery
sync_engine = create_engine(SYNC_DATABASE_URL, echo=DEBUG_DB)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=sync_engine)

from contextlib import contextmanager

@contextmanager
def get_sync_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
