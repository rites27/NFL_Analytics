"""Database engine, session factory, and declarative base.

Supports both local SQLite and live Neon PostgreSQL via DATABASE_URL.
"""

from __future__ import annotations

from collections.abc import Generator
from functools import lru_cache
from pathlib import Path

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    """Shared SQLAlchemy declarative base for all database models."""


def normalize_database_url(url: str) -> str:
    """Normalize postgres:// and postgresql:// URLs to postgresql+psycopg2:// for SQLAlchemy."""
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://") :]
    return url


def _ensure_sqlite_parent_dir(url: str) -> None:
    """Create parent directory for file-based SQLite URLs if missing."""
    prefix = "sqlite:///"
    if not url.startswith(prefix):
        return
    raw_path = url[len(prefix) :]
    if raw_path == ":memory:":
        return
    db_path = Path(raw_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)


def create_db_engine(database_url: str | None = None) -> Engine:
    """Create a cross-dialect SQLAlchemy engine for SQLite or PostgreSQL."""
    raw_url = database_url or get_settings().database_url
    url = normalize_database_url(raw_url)
    is_sqlite = url.startswith("sqlite")

    if is_sqlite:
        _ensure_sqlite_parent_dir(url)
        engine = create_engine(
            url,
            connect_args={"check_same_thread": False},
            future=True,
        )

        @event.listens_for(engine, "connect")
        def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return engine

    return create_engine(
        url,
        pool_pre_ping=True,
        executemany_mode="values_plus_batch",
        future=True,
    )


@lru_cache(maxsize=1)
def _get_default_session_factory() -> sessionmaker[Session]:
    """Create and cache the default engine and sessionmaker for app requests."""
    return sessionmaker(
        bind=create_db_engine(),
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )


def get_session_factory(engine: Engine | None = None) -> sessionmaker[Session]:
    """Return a configured SQLAlchemy sessionmaker bound to the given or cached default engine."""
    if engine is None:
        return _get_default_session_factory()
    return sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session and closing it afterward."""
    session_factory = get_session_factory()
    db = session_factory()
    try:
        yield db
    finally:
        db.close()
