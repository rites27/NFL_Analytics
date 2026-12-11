"""Players Explorer, Profiles, Stats, and Comparison router."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.players import (
    PlayerCareerResponse,
    PlayerComparisonResponse,
    PlayerGamesResponse,
    PlayerListResponse,
    PlayerProfileResponse,
    PlayerSeasonsResponse,
)
from app.services.players_service import (
    compare_players,
    get_player_career,
    get_player_games,
    get_player_profile,
    get_player_seasons,
    list_players,
)

router = APIRouter(prefix="/players", tags=["Players"])


@router.get("", response_model=PlayerListResponse)
def players_explorer(
    search: str | None = Query(default=None, description="Search player display name."),
    position: str | None = Query(default=None, description="Exact position (e.g., QB, WR)."),
    position_group: str | None = Query(
        default=None, description="Position group (e.g., QB, RB, WR, TE, DB)."
    ),
    team: str | None = Query(default=None, description="Team abbreviation (e.g., KC)."),
    season: int | None = Query(
        default=None, ge=2015, le=2030, description="Filter players on a roster in season."
    ),
    page: int = Query(default=1, ge=1, description="Page number (1-based)."),
    page_size: int = Query(default=10, ge=1, le=100, description="Items per page."),
    db: Session = Depends(get_db),
) -> PlayerListResponse:
    """Search, filter, and paginate NFL players."""
    return list_players(
        db=db,
        search=search,
        position=position,
        position_group=position_group,
        team=team,
        season=season,
        page=page,
        page_size=page_size,
    )


# Registered before /{gsis_id} so '/players/compare' is matched explicitly.
@router.get("/compare", response_model=PlayerComparisonResponse)
def players_compare(
    player_ids: list[str] = Query(
        ...,
        description="2 to 4 player gsis_id values to compare.",
    ),
    season: int | None = Query(
        default=None,
        ge=2015,
        le=2030,
        description="Optional season (2015-2026+). Omit for career totals.",
    ),
    season_type: Literal["REG", "POST", "ALL"] = Query(default="REG"),
    include_fantasy: bool = Query(
        default=False,
        description="Include optional fantasy points fields.",
    ),
    db: Session = Depends(get_db),
) -> PlayerComparisonResponse:
    """Compare 2 to 4 players side by side with totals and per_game_with_stats."""
    return compare_players(
        db=db,
        player_ids=player_ids,
        season=season,
        season_type=season_type,
        include_fantasy=include_fantasy,
    )


@router.get("/{gsis_id}", response_model=PlayerProfileResponse)
def player_profile(
    gsis_id: str,
    db: Session = Depends(get_db),
) -> PlayerProfileResponse:
    """Return full biographical profile for a single player."""
    return get_player_profile(db=db, gsis_id=gsis_id)


@router.get("/{gsis_id}/career", response_model=PlayerCareerResponse)
def player_career(
    gsis_id: str,
    season_type: Literal["REG", "POST", "ALL"] = Query(default="REG"),
    include_fantasy: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> PlayerCareerResponse:
    """Return 2015-2025 aggregated career statistics for a player."""
    return get_player_career(
        db=db,
        gsis_id=gsis_id,
        season_type=season_type,
        include_fantasy=include_fantasy,
    )


@router.get("/{gsis_id}/seasons", response_model=PlayerSeasonsResponse)
def player_seasons(
    gsis_id: str,
    season_type: Literal["REG", "POST", "ALL"] = Query(default="REG"),
    include_fantasy: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> PlayerSeasonsResponse:
    """Return season-by-season statistics for a player."""
    return get_player_seasons(
        db=db,
        gsis_id=gsis_id,
        season_type=season_type,
        include_fantasy=include_fantasy,
    )


@router.get("/{gsis_id}/games", response_model=PlayerGamesResponse)
def player_games(
    gsis_id: str,
    season: int | None = Query(default=None, ge=2015, le=2030),
    season_type: Literal["REG", "POST", "ALL"] = Query(default="ALL"),
    include_fantasy: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=10, ge=1, le=100),
    db: Session = Depends(get_db),
) -> PlayerGamesResponse:
    """Return paginated match-wise game log for a player."""
    return get_player_games(
        db=db,
        gsis_id=gsis_id,
        season=season,
        season_type=season_type,
        include_fantasy=include_fantasy,
        page=page,
        page_size=page_size,
    )
