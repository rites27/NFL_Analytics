"""Database queries for Statistical Leaders."""

from __future__ import annotations

from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.models.nfl import Player, PlayerWeeklyStat
from app.schemas.common import compute_total_pages
from app.schemas.leaders import LeaderItem, LeadersResponse

# Mapping of allowed leaderboard categories to their qualifying attempt/activity column.
CATEGORY_ACTIVITY_COLUMN: dict[str, str] = {
    "passing_yards": "attempts",
    "passing_tds": "attempts",
    "rushing_yards": "carries",
    "rushing_tds": "carries",
    "receiving_yards": "targets",
    "receiving_tds": "targets",
    "receptions": "targets",
    "def_sacks": "def_sacks",
    "def_interceptions": "def_interceptions",
    "def_tackles_solo": "def_tackles_solo",
    "fg_made": "fg_att",
}


def get_statistical_leaders(
    db: Session,
    category: str,
    season: int | None,
    season_type: str,
    min_games: int,
    position_group: str | None,
    position: str | None,
    page: int,
    page_size: int,
) -> LeadersResponse:
    """Return paginated statistical leaders with min_games_with_stats and position filters."""
    stat_col = getattr(PlayerWeeklyStat, category)
    activity_col = getattr(PlayerWeeklyStat, CATEGORY_ACTIVITY_COLUMN[category])

    stat_sum = func.coalesce(func.sum(stat_col), 0).label("stat_value")
    activity_sum = func.coalesce(func.sum(activity_col), 0).label("activity_value")
    games_cnt = func.count(func.distinct(PlayerWeeklyStat.game_id)).label("games_with_stats")
    passing_yards_sum = func.coalesce(func.sum(PlayerWeeklyStat.passing_yards), 0).label(
        "passing_yards"
    )
    rushing_yards_sum = func.coalesce(func.sum(PlayerWeeklyStat.rushing_yards), 0).label(
        "rushing_yards"
    )
    receiving_yards_sum = func.coalesce(func.sum(PlayerWeeklyStat.receiving_yards), 0).label(
        "receiving_yards"
    )
    total_tds_sum = (
        func.coalesce(func.sum(PlayerWeeklyStat.passing_tds), 0)
        + func.coalesce(func.sum(PlayerWeeklyStat.rushing_tds), 0)
        + func.coalesce(func.sum(PlayerWeeklyStat.receiving_tds), 0)
        + func.coalesce(func.sum(PlayerWeeklyStat.def_tds), 0)
        + func.coalesce(func.sum(PlayerWeeklyStat.special_teams_tds), 0)
    ).label("total_tds")

    stmt = (
        select(
            PlayerWeeklyStat.player_id,
            Player.display_name,
            Player.position,
            Player.position_group,
            func.max(PlayerWeeklyStat.team).label("team"),
            Player.headshot,
            games_cnt,
            stat_sum,
            activity_sum,
            passing_yards_sum,
            rushing_yards_sum,
            receiving_yards_sum,
            total_tds_sum,
        )
        .join(Player, PlayerWeeklyStat.player_id == Player.gsis_id)
        .where(
            PlayerWeeklyStat.player_id.is_not(None),
            PlayerWeeklyStat.season_type == season_type,
        )
    )

    if season is not None:
        stmt = stmt.where(PlayerWeeklyStat.season == season)
    if position_group:
        stmt = stmt.where(Player.position_group == position_group.strip().upper())
    if position:
        stmt = stmt.where(Player.position == position.strip().upper())

    stmt = stmt.group_by(
        PlayerWeeklyStat.player_id,
        Player.display_name,
        Player.position,
        Player.position_group,
        Player.headshot,
    ).having(
        games_cnt >= min_games,
        activity_sum > 0,
        stat_sum > 0,
    )

    total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
    offset = (page - 1) * page_size
    rows = db.execute(
        stmt.order_by(desc("stat_value"), desc("games_with_stats"))
        .offset(offset)
        .limit(page_size)
    ).all()

    items = [
        LeaderItem(
            rank=offset + idx,
            player_id=r.player_id,
            display_name=r.display_name,
            position=r.position,
            position_group=r.position_group,
            team=r.team,
            headshot=r.headshot,
            games_with_stats=int(r.games_with_stats),
            stat_value=round(float(r.stat_value), 2),
            passing_yards=int(r.passing_yards),
            rushing_yards=int(r.rushing_yards),
            receiving_yards=int(r.receiving_yards),
            total_tds=int(r.total_tds),
        )
        for idx, r in enumerate(rows, start=1)
    ]

    return LeadersResponse(
        category=category,
        season=season,
        season_type=season_type,
        min_games=min_games,
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=compute_total_pages(total, page_size),
    )
