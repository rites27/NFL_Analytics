"""Pydantic schemas for the NFL Dashboard endpoints."""

from __future__ import annotations

from datetime import date
from pydantic import BaseModel


class DashboardLeaderItem(BaseModel):
    """Top player summary for a dashboard stat category."""

    player_id: str
    display_name: str
    position: str | None
    team: str
    headshot: str | None
    games_with_stats: int
    stat_value: float


class DashboardSuperBowlSummary(BaseModel):
    """Super Bowl result summary for the dashboard."""

    season: int
    game_id: str
    gameday: date
    winner_team: str
    winner_name: str
    winner_logo: str | None
    winner_score: int
    loser_team: str
    loser_name: str
    loser_score: int
    stadium: str


class DashboardScoringTrendItem(BaseModel):
    """Season-level scoring trend point."""

    season: int
    games_played: int
    avg_total_points: float


class DashboardOverviewResponse(BaseModel):
    """Dashboard overview payload."""

    season: int
    season_type: str
    total_games_in_season: int
    total_players_in_db: int
    active_teams_count: int
    latest_super_bowl: DashboardSuperBowlSummary | None
    passing_leader: DashboardLeaderItem | None
    rushing_leader: DashboardLeaderItem | None
    receiving_leader: DashboardLeaderItem | None
    scoring_trend: list[DashboardScoringTrendItem]
