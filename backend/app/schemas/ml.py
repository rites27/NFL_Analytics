"""Pydantic schemas for Historical Analysis and ML Performance Analytics APIs."""

from __future__ import annotations

from typing import Any
from pydantic import BaseModel


class HistoricalAnalysisResponse(BaseModel):
    """Historical statistical analysis payload (2015-2025)."""

    generated_at: str | None = None
    seasons_covered: list[int]
    season_trends: list[dict[str, Any]]
    venue_comparison: dict[str, Any]
    position_analytics: dict[str, Any]
    formulas: dict[str, str]


class MLOverviewResponse(BaseModel):
    """ML model comparison and limitations overview."""

    generated_at: str | None = None
    split_strategy: str
    limitations: list[str]
    targets: dict[str, Any]


class MLPredictionItem(BaseModel):
    """Single holdout prediction record with uncertainty bounds."""

    player_id: str
    player_name: str | None
    position_group: str
    season: int
    week: int
    gameday: str
    team: str
    opponent_team: str
    actual_yards: float
    baseline_pred: float
    linear_regression_pred: float
    random_forest_pred: float
    rf_interval_low: float
    rf_interval_high: float


class MLPredictionsResponse(BaseModel):
    """Filterable holdout predictions for scatter/comparison charts."""

    target: str
    population_description: str
    limitations: list[str]
    total: int
    items: list[MLPredictionItem]


class UpcomingPredictionItem(BaseModel):
    """Single upcoming-match yardage estimate for an active player."""

    player_id: str
    player_name: str
    position_group: str
    team: str
    opponent_team: str
    season: int
    week: int
    gameday: str
    is_home: bool
    is_indoor: bool
    target: str
    model_name: str
    recent_3_avg: float
    recent_5_avg: float
    opp_5_allowed_avg: float
    predicted_yards: float
    range_low: float
    range_high: float


class UpcomingPredictionsResponse(BaseModel):
    """Paginated upcoming-match yardage estimates."""

    season: int | None
    week: int | None
    updated_at: str | None
    disclaimer: str
    total: int
    page: int
    page_size: int
    total_pages: int
    items: list[UpcomingPredictionItem]
