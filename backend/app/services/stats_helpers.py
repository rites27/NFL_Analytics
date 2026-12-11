"""Shared SQLAlchemy aggregation helpers for player and team statistics."""

from __future__ import annotations

from typing import Any

from sqlalchemy import func

from app.models.nfl import PlayerWeeklyStat
from app.schemas.players import PlayerPerGameWithStats, PlayerStatTotals

STATS_LIMITATION_NOTE = (
    "games_with_stats counts distinct games where the player recorded at least one "
    "tracked statistical event in player_weekly_stats. Snap-only appearances without "
    "a recorded stat are not included."
)


def player_stat_agg_columns() -> list[Any]:
    """Return shared SQLAlchemy aggregate columns for PlayerWeeklyStat."""
    return [
        func.count(func.distinct(PlayerWeeklyStat.game_id)).label("games_with_stats"),
        func.coalesce(func.sum(PlayerWeeklyStat.completions), 0).label("completions"),
        func.coalesce(func.sum(PlayerWeeklyStat.attempts), 0).label("attempts"),
        func.coalesce(func.sum(PlayerWeeklyStat.passing_yards), 0).label("passing_yards"),
        func.coalesce(func.sum(PlayerWeeklyStat.passing_tds), 0).label("passing_tds"),
        func.coalesce(func.sum(PlayerWeeklyStat.passing_interceptions), 0).label(
            "passing_interceptions"
        ),
        func.coalesce(func.sum(PlayerWeeklyStat.sacks_suffered), 0).label("sacks_suffered"),
        func.coalesce(func.sum(PlayerWeeklyStat.carries), 0).label("carries"),
        func.coalesce(func.sum(PlayerWeeklyStat.rushing_yards), 0).label("rushing_yards"),
        func.coalesce(func.sum(PlayerWeeklyStat.rushing_tds), 0).label("rushing_tds"),
        func.coalesce(func.sum(PlayerWeeklyStat.receptions), 0).label("receptions"),
        func.coalesce(func.sum(PlayerWeeklyStat.targets), 0).label("targets"),
        func.coalesce(func.sum(PlayerWeeklyStat.receiving_yards), 0).label("receiving_yards"),
        func.coalesce(func.sum(PlayerWeeklyStat.receiving_tds), 0).label("receiving_tds"),
        func.coalesce(func.sum(PlayerWeeklyStat.def_tackles_solo), 0).label("def_tackles_solo"),
        func.coalesce(func.sum(PlayerWeeklyStat.def_tackle_assists), 0).label(
            "def_tackle_assists"
        ),
        func.coalesce(func.sum(PlayerWeeklyStat.def_sacks), 0.0).label("def_sacks"),
        func.coalesce(func.sum(PlayerWeeklyStat.def_interceptions), 0).label(
            "def_interceptions"
        ),
        func.coalesce(func.sum(PlayerWeeklyStat.def_pass_defended), 0).label(
            "def_pass_defended"
        ),
        func.coalesce(func.sum(PlayerWeeklyStat.def_tds), 0).label("def_tds"),
        func.coalesce(func.sum(PlayerWeeklyStat.fg_made), 0).label("fg_made"),
        func.coalesce(func.sum(PlayerWeeklyStat.fg_att), 0).label("fg_att"),
        func.coalesce(func.sum(PlayerWeeklyStat.pat_made), 0).label("pat_made"),
        func.coalesce(func.sum(PlayerWeeklyStat.pat_att), 0).label("pat_att"),
        func.coalesce(func.sum(PlayerWeeklyStat.special_teams_tds), 0).label(
            "special_teams_tds"
        ),
        func.coalesce(func.sum(PlayerWeeklyStat.fantasy_points), 0.0).label("fantasy_points"),
        func.coalesce(func.sum(PlayerWeeklyStat.fantasy_points_ppr), 0.0).label(
            "fantasy_points_ppr"
        ),
    ]


def build_player_totals(row: Any, include_fantasy: bool = False) -> PlayerStatTotals:
    """Convert an aggregated SQLAlchemy row into PlayerStatTotals."""
    passing_tds = int(row.passing_tds or 0)
    rushing_tds = int(row.rushing_tds or 0)
    receiving_tds = int(row.receiving_tds or 0)
    def_tds = int(row.def_tds or 0)
    st_tds = int(row.special_teams_tds or 0)

    return PlayerStatTotals(
        completions=int(row.completions or 0),
        attempts=int(row.attempts or 0),
        passing_yards=int(row.passing_yards or 0),
        passing_tds=passing_tds,
        passing_interceptions=int(row.passing_interceptions or 0),
        sacks_suffered=int(row.sacks_suffered or 0),
        carries=int(row.carries or 0),
        rushing_yards=int(row.rushing_yards or 0),
        rushing_tds=rushing_tds,
        receptions=int(row.receptions or 0),
        targets=int(row.targets or 0),
        receiving_yards=int(row.receiving_yards or 0),
        receiving_tds=receiving_tds,
        def_tackles_solo=int(row.def_tackles_solo or 0),
        def_tackle_assists=int(row.def_tackle_assists or 0),
        def_sacks=round(float(row.def_sacks or 0.0), 2),
        def_interceptions=int(row.def_interceptions or 0),
        def_pass_defended=int(row.def_pass_defended or 0),
        def_tds=def_tds,
        fg_made=int(row.fg_made or 0),
        fg_att=int(row.fg_att or 0),
        pat_made=int(row.pat_made or 0),
        pat_att=int(row.pat_att or 0),
        total_tds=passing_tds + rushing_tds + receiving_tds + def_tds + st_tds,
        fantasy_points=round(float(row.fantasy_points or 0.0), 2) if include_fantasy else None,
        fantasy_points_ppr=(
            round(float(row.fantasy_points_ppr or 0.0), 2) if include_fantasy else None
        ),
    )


def build_per_game_with_stats(
    totals: PlayerStatTotals, games_with_stats: int
) -> PlayerPerGameWithStats | None:
    """Compute per-game-with-stats metrics; returns None when games_with_stats == 0."""
    if games_with_stats <= 0:
        return None

    return PlayerPerGameWithStats(
        passing_yards_pg=round(totals.passing_yards / games_with_stats, 2),
        passing_tds_pg=round(totals.passing_tds / games_with_stats, 2),
        rushing_yards_pg=round(totals.rushing_yards / games_with_stats, 2),
        rushing_tds_pg=round(totals.rushing_tds / games_with_stats, 2),
        receptions_pg=round(totals.receptions / games_with_stats, 2),
        receiving_yards_pg=round(totals.receiving_yards / games_with_stats, 2),
        receiving_tds_pg=round(totals.receiving_tds / games_with_stats, 2),
        def_tackles_solo_pg=round(totals.def_tackles_solo / games_with_stats, 2),
        def_sacks_pg=round(totals.def_sacks / games_with_stats, 2),
        def_interceptions_pg=round(totals.def_interceptions / games_with_stats, 2),
        fg_made_pg=round(totals.fg_made / games_with_stats, 2),
        total_tds_pg=round(totals.total_tds / games_with_stats, 2),
        yards_per_attempt=(
            round(totals.passing_yards / totals.attempts, 2) if totals.attempts > 0 else None
        ),
        yards_per_carry=(
            round(totals.rushing_yards / totals.carries, 2) if totals.carries > 0 else None
        ),
        yards_per_reception=(
            round(totals.receiving_yards / totals.receptions, 2) if totals.receptions > 0 else None
        ),
        catch_rate_pct=(
            round((totals.receptions / totals.targets) * 100.0, 1)
            if totals.targets > 0
            else None
        ),
    )
