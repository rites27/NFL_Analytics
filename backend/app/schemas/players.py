"""Pydantic schemas for Players Explorer, Profiles, Stats, and Comparison."""

from __future__ import annotations

from datetime import date
from pydantic import BaseModel

from app.schemas.common import TeamBadge


class PlayerListItem(BaseModel):
    """Summary player row for Player Explorer."""

    gsis_id: str
    display_name: str
    position: str | None
    position_group: str | None
    latest_team: str
    jersey_number: str | None
    rookie_season: int
    last_season: int
    status: str | None
    headshot: str | None


class PlayerListResponse(BaseModel):
    """Paginated list of players."""

    items: list[PlayerListItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class PlayerProfileResponse(BaseModel):
    """Detailed player profile."""

    gsis_id: str
    display_name: str
    first_name: str
    last_name: str
    position: str | None
    position_group: str | None
    status: str | None
    birth_date: date | None
    height: int | None
    weight: int | None
    college_name: str
    jersey_number: str | None
    rookie_season: int
    last_season: int
    latest_team: str
    team_info: TeamBadge | None
    years_of_experience: int | None
    headshot: str | None
    draft_year: int | None
    draft_round: int | None
    draft_pick: int | None
    draft_team: str | None
    seasons_with_stats: list[int]


class PlayerStatTotals(BaseModel):
    """Aggregated NFL performance statistics."""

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
    targets: int
    receiving_yards: int
    receiving_tds: int
    def_tackles_solo: int
    def_tackle_assists: int
    def_sacks: float
    def_interceptions: int
    def_pass_defended: int
    def_tds: int
    fg_made: int
    fg_att: int
    pat_made: int
    pat_att: int
    total_tds: int
    fantasy_points: float | None = None
    fantasy_points_ppr: float | None = None


class PlayerPerGameWithStats(BaseModel):
    """Per-game averages divided by games_with_stats (not snap appearances)."""

    passing_yards_pg: float
    passing_tds_pg: float
    rushing_yards_pg: float
    rushing_tds_pg: float
    receptions_pg: float
    receiving_yards_pg: float
    receiving_tds_pg: float
    def_tackles_solo_pg: float
    def_sacks_pg: float
    def_interceptions_pg: float
    fg_made_pg: float
    total_tds_pg: float
    yards_per_attempt: float | None
    yards_per_carry: float | None
    yards_per_reception: float | None
    catch_rate_pct: float | None


class PlayerCareerResponse(BaseModel):
    """Career statistics (2015-2025) for a single player."""

    gsis_id: str
    display_name: str
    position: str | None
    season_type: str
    games_with_stats: int
    totals: PlayerStatTotals
    per_game_with_stats: PlayerPerGameWithStats | None
    stats_note: str


class PlayerSeasonStatItem(BaseModel):
    """Single season row in a player's season-by-season breakdown."""

    season: int
    team: str
    games_with_stats: int
    completions: int
    attempts: int
    passing_yards: int
    passing_tds: int
    passing_interceptions: int
    carries: int
    rushing_yards: int
    rushing_tds: int
    receptions: int
    targets: int
    receiving_yards: int
    receiving_tds: int
    def_tackles_solo: int
    def_sacks: float
    def_interceptions: int
    fg_made: int
    fg_att: int
    fantasy_points: float | None = None
    fantasy_points_ppr: float | None = None


class PlayerSeasonsResponse(BaseModel):
    """Season-by-season statistics for a player."""

    gsis_id: str
    display_name: str
    season_type: str
    items: list[PlayerSeasonStatItem]


class PlayerGameStatItem(BaseModel):
    """Single game row in a player's match-wise game log."""

    season: int
    week: int
    season_type: str
    game_id: str
    gameday: date | None
    team: str
    opponent_team: str | None
    home_team: str | None
    away_team: str | None
    home_score: int | None
    away_score: int | None
    completions: int
    attempts: int
    passing_yards: int
    passing_tds: int
    passing_interceptions: int
    carries: int
    rushing_yards: int
    rushing_tds: int
    receptions: int
    targets: int
    receiving_yards: int
    receiving_tds: int
    def_tackles_solo: int
    def_sacks: float
    def_interceptions: int
    fg_made: int
    fg_att: int
    fantasy_points: float | None = None
    fantasy_points_ppr: float | None = None


class PlayerGamesResponse(BaseModel):
    """Paginated match-wise game log for a player."""

    gsis_id: str
    display_name: str
    items: list[PlayerGameStatItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class PlayerComparisonItem(BaseModel):
    """Single player's comparison metrics."""

    gsis_id: str
    display_name: str
    position: str | None
    position_group: str | None
    team: str
    headshot: str | None
    games_with_stats: int
    has_stats: bool
    totals: PlayerStatTotals
    per_game_with_stats: PlayerPerGameWithStats | None


class PlayerComparisonResponse(BaseModel):
    """Side-by-side player comparison payload."""

    season: int | None
    season_type: str
    same_position_group: bool
    comparison_note: str | None
    limitation_note: str
    players: list[PlayerComparisonItem]
