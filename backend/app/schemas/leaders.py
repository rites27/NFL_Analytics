"""Pydantic schemas for Statistical Leaders."""

from __future__ import annotations

from pydantic import BaseModel


class LeaderItem(BaseModel):
    """Single ranked player in a statistical leaderboard."""

    rank: int
    player_id: str
    display_name: str
    position: str | None
    position_group: str | None
    team: str
    headshot: str | None
    games_with_stats: int
    stat_value: float
    passing_yards: int
    rushing_yards: int
    receiving_yards: int
    total_tds: int


class LeadersResponse(BaseModel):
    """Paginated statistical leaders response."""

    category: str
    season: int | None
    season_type: str
    min_games: int
    items: list[LeaderItem]
    total: int
    page: int
    page_size: int
    total_pages: int
