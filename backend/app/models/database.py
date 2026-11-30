"""Database connection and request-scoped sessions."""

import os
from pathlib import Path
from collections.abc import Generator

from dotenv import load_dotenv
from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

load_dotenv(Path(__file__).resolve().parents[2] / ".env")

DATABASE_URL = os.getenv("DATABASE_URL")
engine: Engine | None = create_engine(DATABASE_URL, pool_pre_ping=True) if DATABASE_URL else None
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False) if engine else None


def get_db() -> Generator[Session, None, None]:
    if SessionLocal is None:
        from fastapi import HTTPException

        raise HTTPException(status_code=503, detail="Database is not configured")
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def database_status() -> tuple[bool, bool]:
    if engine is None:
        return False, False
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True, True
    except Exception:
        return True, False
