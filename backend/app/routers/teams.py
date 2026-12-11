"""Teams Explorer and Team Season Analytics router."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Path as ApiPath, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.teams import TeamListResponse, TeamSeasonAnalyticsResponse
from app.services.teams_service import get_team_season_analytics, list_teams

router = APIRouter(prefix="/teams", tags=["Teams"])


@router.get("", response_model=TeamListResponse)
def teams_explorer(
    conference: Literal["AFC", "NFC"] | None = Query(default=None),
    division: str | None = Query(default=None),
    active_only: bool = Query(
        default=True,
        description="Filter to active teams from the latest seeded season.",
    ),
    db: Session = Depends(get_db),
) -> TeamListResponse:
    """List NFL teams with conference and division filters."""
    return list_teams(
        db=db,
        conference=conference,
        division=division,
        active_only=active_only,
    )


@router.get("/{team_abbr}/seasons/{season}", response_model=TeamSeasonAnalyticsResponse)
def team_season_analytics(
    team_abbr: str,
    season: int = ApiPath(..., ge=2015, le=2030),
    season_type: Literal["REG", "POST", "ALL"] = Query(default="REG"),
    db: Session = Depends(get_db),
) -> TeamSeasonAnalyticsResponse:
    """Return team record (with ties), offense, defense, schedule, and roster for a season."""
    return get_team_season_analytics(
        db=db,
        team_abbr=team_abbr,
        season=season,
        season_type=season_type,
    )
