"""Pydantic schemas for Teams Explorer and Team Season Analytics."""

from __future__ import annotations

from datetime import date
from pydantic import BaseModel

from app.schemas.common import TeamBadge


class TeamListResponse(BaseModel):
    """List of NFL teams."""

    items: list[TeamBadge]
    total: int


class TeamRecord(BaseModel):
    """Team win-loss-tie record and scoring splits."""

    games_played: int
    wins: int
    losses: int
    ties: int
    win_pct: float
    home_wins: int
    home_losses: int
    home_ties: int
    away_wins: int
    away_losses: int
    away_ties: int
    points_for: int
    points_against: int
    point_diff: int


class TeamOffenseSummary(BaseModel):
    """Aggregated team offensive statistics."""

    completions: int
    attempts: int
    passing_yards: int
    passing_tds: int
    passing_interceptions: int
    sacks_suffered: int
    carries: int
    rushing_yards: int
    rushing_tds: int
    receptions: int
    receiving_yards: int
    receiving_tds: int


class TeamDefenseSummary(BaseModel):
    """Aggregated team defensive, penalty, and kicking totals."""

    def_tackles_solo: int
    def_sacks: float
    def_interceptions: int
    def_tds: int
    penalties: int
    penalty_yards: int
    fumbles_lost_total: int
    fg_made: int
    fg_att: int
    pat_made: int
    pat_att: int


class TeamGameResult(BaseModel):
    """Single game result for a team season."""

    game_id: str
    week: int
    game_type: str
    gameday: date
    opponent_team: str
    is_home: bool
    team_score: int | None
    opponent_score: int | None
    result_label: str | None


class TeamRosterMember(BaseModel):
    """Season roster entry for a team."""

    gsis_id: str
    full_name: str | None
    position: str | None
    jersey_number: str | None
    status: str | None
    years_exp: int | None


class TeamSeasonAnalyticsResponse(BaseModel):
    """Comprehensive team season analytics payload."""

    team: TeamBadge
    season: int
    season_type: str
    record: TeamRecord
    offense: TeamOffenseSummary
    defense_and_discipline: TeamDefenseSummary
    games: list[TeamGameResult]
    roster: list[TeamRosterMember]
