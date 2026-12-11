"""Initialize database tables using cross-dialect SQLAlchemy models."""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import Engine

from app.database import Base, create_db_engine
import app.models  # noqa: F401 - ensures all ORM models are registered on Base.metadata


def init_database(engine: Engine | None = None) -> Engine:
    """Create all database tables if they do not already exist."""
    db_engine = engine or create_db_engine()
    Base.metadata.create_all(bind=db_engine)
    return db_engine


def main() -> int:
    """CLI entry point for initializing database tables."""
    engine = init_database()
    table_names = sorted(Base.metadata.tables.keys())
    print(f"Initialized {len(table_names)} tables on {engine.dialect.name}: {', '.join(table_names)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
