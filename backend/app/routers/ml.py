"""Historical Analytics and ML Performance Analytics router."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.ml import (
    HistoricalAnalysisResponse,
    MLOverviewResponse,
    MLPredictionsResponse,
    UpcomingPredictionsResponse,
)
from app.services.ml_service import (
    get_historical_analysis,
    get_ml_overview,
    get_ml_predictions,
    get_upcoming_predictions,
)

router = APIRouter(tags=["ML & Historical Analytics"])


@router.get("/analytics/historical", response_model=HistoricalAnalysisResponse)
def historical_analytics() -> HistoricalAnalysisResponse:
    """Return 2015-2025 league, venue, and position-specific statistical analysis."""
    return HistoricalAnalysisResponse(**get_historical_analysis())


@router.get("/ml/overview", response_model=MLOverviewResponse)
def ml_overview() -> MLOverviewResponse:
    """Return chronological ML model evaluation metrics, baseline comparisons, and limitations."""
    return MLOverviewResponse(**get_ml_overview())


@router.get("/ml/predictions", response_model=MLPredictionsResponse)
def ml_predictions(
    target: Literal["passing_yards", "rushing_yards", "receiving_yards"] = Query(
        default="passing_yards"
    ),
    season: int | None = Query(default=None, ge=2024, le=2025),
    limit: int = Query(default=100, ge=1, le=200),
) -> MLPredictionsResponse:
    """Return 2024-2025 holdout predictions with uncertainty bounds."""
    return MLPredictionsResponse(
        **get_ml_predictions(target=target, season=season, limit=limit)
    )


@router.get("/ml/upcoming", response_model=UpcomingPredictionsResponse)
def ml_upcoming_predictions(
    target: Literal["passing_yards", "rushing_yards", "receiving_yards"] | None = Query(
        default=None
    ),
    position_group: Literal["QB", "RB", "WR", "TE"] | None = Query(default=None),
    team: str | None = Query(default=None),
    search: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> UpcomingPredictionsResponse:
    """Return precomputed upcoming-match yardage estimates for active players."""
    return UpcomingPredictionsResponse(
        **get_upcoming_predictions(
            db=db,
            target=target,
            position_group=position_group,
            team=team,
            search=search,
            page=page,
            page_size=page_size,
        )
    )
