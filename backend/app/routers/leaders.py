"""Statistical Leaders router."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.leaders import LeadersResponse
from app.services.leaders_service import get_statistical_leaders

router = APIRouter(prefix="/leaders", tags=["Statistical Leaders"])


@router.get("", response_model=LeadersResponse)
def statistical_leaders(
    category: Literal[
        "passing_yards",
        "passing_tds",
        "rushing_yards",
        "rushing_tds",
        "receiving_yards",
        "receiving_tds",
        "receptions",
        "def_sacks",
        "def_interceptions",
        "def_tackles_solo",
        "fg_made",
    ] = Query(default="passing_yards"),
    season: int | None = Query(
        default=None,
        ge=2015,
        le=2030,
        description="Optional season (2015-2026+). Omit for career leaders.",
    ),
    season_type: Literal["REG", "POST"] = Query(default="REG"),
    min_games: int = Query(
        default=1,
        ge=1,
        le=22,
        description="Minimum games_with_stats required.",
    ),
    position_group: str | None = Query(default=None),
    position: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> LeadersResponse:
    """Return paginated statistical leaders for a category and season/career filter."""
    return get_statistical_leaders(
        db=db,
        category=category,
        season=season,
        season_type=season_type,
        min_games=min_games,
        position_group=position_group,
        position=position,
        page=page,
        page_size=page_size,
    )
