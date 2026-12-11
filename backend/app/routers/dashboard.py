"""NFL Dashboard router."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.dashboard import DashboardOverviewResponse
from app.services.dashboard_service import get_dashboard_overview

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/overview", response_model=DashboardOverviewResponse)
def dashboard_overview(
    season: int | None = Query(
        default=None,
        ge=2015,
        le=2030,
        description="Target NFL season (2015-2026+). Defaults to latest available season.",
    ),
    season_type: Literal["REG", "POST", "ALL"] = Query(
        default="REG",
        description="Regular season (REG), postseason (POST), or all games (ALL).",
    ),
    db: Session = Depends(get_db),
) -> DashboardOverviewResponse:
    """Return summary KPIs, season leaders, latest Super Bowl, and scoring trend."""
    return get_dashboard_overview(db=db, season=season, season_type=season_type)
