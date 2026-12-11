"""Seasons, Standings, and Super Bowl Champions router."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Path as ApiPath
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.seasons import (
    SeasonsListResponse,
    SeasonStandingsResponse,
    SuperBowlsResponse,
)
from app.services.seasons_service import (
    get_season_standings,
    list_seasons,
    list_super_bowls,
)

router = APIRouter(tags=["Seasons & Super Bowls"])


@router.get("/seasons", response_model=SeasonsListResponse)
def seasons_overview(db: Session = Depends(get_db)) -> SeasonsListResponse:
    """Return overview of all seeded NFL seasons (2015-2025)."""
    return list_seasons(db=db)


@router.get("/seasons/{season}/standings", response_model=SeasonStandingsResponse)
def season_standings(
    season: int = ApiPath(..., ge=2015, le=2030),
    db: Session = Depends(get_db),
) -> SeasonStandingsResponse:
    """Return regular-season standings (with ties) and playoff games for a season."""
    return get_season_standings(db=db, season=season)


@router.get("/super-bowls", response_model=SuperBowlsResponse)
def super_bowls_history(db: Session = Depends(get_db)) -> SuperBowlsResponse:
    """Return Super Bowl champions history (2015-2025)."""
    return list_super_bowls(db=db)
