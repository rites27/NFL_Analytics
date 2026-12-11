"""Pydantic schemas for NFL Seasons, Standings, and Super Bowl Champions."""

from __future__ import annotations

from datetime import date
from pydantic import BaseModel


class SuperBowlBrief(BaseModel):
    """Compact Super Bowl summary attached to a season."""

    game_id: str
    gameday: date
    winner_team: str
    winner_name: str
    winner_score: int
    loser_team: str
    loser_name: str
    loser_score: int
    stadium: str


class SeasonOverviewItem(BaseModel):
    """Summary of one NFL season (2015-2025)."""

    season: int
    total_games: int
    reg_games: int
    post_games: int
    avg_total_points: float | None
    super_bowl: SuperBowlBrief | None


class SeasonsListResponse(BaseModel):
    """List of all 2015-2025 NFL seasons."""

    items: list[SeasonOverviewItem]


class TeamStandingItem(BaseModel):
    """Regular-season team standing row."""

    team_abbr: str
    team_name: str
    team_conf: str
    team_division: str
    team_logo_espn: str
    games_played: int
    wins: int
    losses: int
    ties: int
    win_pct: float
    points_for: int
    points_against: int
    point_diff: int


class PlayoffGameItem(BaseModel):
    """Single postseason game summary."""

    game_id: str
    game_type: str
    week: int
    gameday: date
    away_team: str
    home_team: str
    away_score: int | None
    home_score: int | None
    winner_team: str | None
    stadium: str


class SeasonStandingsResponse(BaseModel):
    """Regular-season standings and playoff games for one season."""

    season: int
    standings: list[TeamStandingItem]
    playoff_games: list[PlayoffGameItem]


class SuperBowlDetailItem(BaseModel):
    """Detailed Super Bowl championship record."""

    season: int
    game_id: str
    gameday: date
    stadium: str
    winner_team: str
    winner_name: str
    winner_logo: str | None
    winner_score: int
    winner_qb: str | None
    winner_coach: str
    loser_team: str
    loser_name: str
    loser_logo: str | None
    loser_score: int
    loser_qb: str | None
    loser_coach: str
    point_margin: int


class SuperBowlsResponse(BaseModel):
    """List of Super Bowl champions (2015-2025)."""

    items: list[SuperBowlDetailItem]
