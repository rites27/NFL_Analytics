"""Idempotent offline database seeder from locally verified NFLverse Parquet files.

Reads only from backend/data/raw/ without modifying any raw Parquet files.
Supports both local SQLite and Neon PostgreSQL.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys
from typing import Any

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import polars as pl
from sqlalchemy import Engine, delete, func, insert, select
from sqlalchemy.orm import Session

from app.database import create_db_engine, get_session_factory
from app.models.nfl import (
    CurrentRoster,
    Game,
    MLUpcomingPrediction,
    Player,
    PlayerSeasonRoster,
    PlayerWeeklyStat,
    Team,
    TeamWeeklyStat,
)
from scripts.init_db import init_database

TARGET_SEASONS = list(range(2015, 2026))
LIVE_SEASON = 2026
DEFAULT_RAW_DIR = BACKEND_DIR / "data" / "raw"
BATCH_SIZE = 2000
PG_VALUES_BATCH_SIZE = 400

# Legacy NFLverse team abbreviations found in weekly_rosters mapped to current teams.team_abbr.
LEGACY_TEAM_MAP = {
    "SL": "STL",
    "HST": "HOU",
    "ARZ": "ARI",
    "CLV": "CLE",
    "BLT": "BAL",
}

PLAYER_STAT_COLUMNS = [
    "season",
    "week",
    "season_type",
    "game_id",
    "player_id",
    "player_name",
    "player_display_name",
    "position",
    "position_group",
    "team",
    "opponent_team",
    "completions",
    "attempts",
    "passing_yards",
    "passing_tds",
    "passing_interceptions",
    "sacks_suffered",
    "sack_yards_lost",
    "passing_air_yards",
    "passing_yards_after_catch",
    "passing_first_downs",
    "passing_epa",
    "passing_cpoe",
    "passing_2pt_conversions",
    "carries",
    "rushing_yards",
    "rushing_tds",
    "rushing_fumbles",
    "rushing_fumbles_lost",
    "rushing_first_downs",
    "rushing_epa",
    "rushing_2pt_conversions",
    "receptions",
    "targets",
    "receiving_yards",
    "receiving_tds",
    "receiving_fumbles",
    "receiving_fumbles_lost",
    "receiving_air_yards",
    "receiving_yards_after_catch",
    "receiving_first_downs",
    "receiving_epa",
    "receiving_2pt_conversions",
    "target_share",
    "air_yards_share",
    "wopr",
    "def_tackles_solo",
    "def_tackles_with_assist",
    "def_tackle_assists",
    "def_tackles_for_loss",
    "def_tackles_for_loss_yards",
    "def_fumbles_forced",
    "def_sacks",
    "def_sack_yards",
    "def_qb_hits",
    "def_interceptions",
    "def_interception_yards",
    "def_pass_defended",
    "def_tds",
    "def_safeties",
    "special_teams_tds",
    "fg_made",
    "fg_att",
    "fg_missed",
    "fg_blocked",
    "fg_long",
    "fg_pct",
    "pat_made",
    "pat_att",
    "pat_missed",
    "pat_blocked",
    "pat_pct",
    "gwfg_made",
    "gwfg_att",
    "fantasy_points",
    "fantasy_points_ppr",
]

TEAM_STAT_COLUMNS = [
    "season",
    "week",
    "season_type",
    "game_id",
    "team",
    "opponent_team",
    "completions",
    "attempts",
    "passing_yards",
    "passing_tds",
    "passing_interceptions",
    "sacks_suffered",
    "passing_epa",
    "carries",
    "rushing_yards",
    "rushing_tds",
    "rushing_epa",
    "receptions",
    "targets",
    "receiving_yards",
    "receiving_tds",
    "def_tackles_solo",
    "def_sacks",
    "def_interceptions",
    "def_tds",
    "penalties",
    "penalty_yards",
    "fumbles_total",
    "fumbles_lost_total",
    "fg_made",
    "fg_att",
    "pat_made",
    "pat_att",
]


def _bulk_insert_chunks(session: Session, model: Any, rows: list[dict[str, Any]]) -> None:
    """Insert dictionary rows in fixed-size batches (multi-row VALUES on PostgreSQL)."""
    is_pg = session.bind is not None and session.bind.dialect.name == "postgresql"
    chunk_size = PG_VALUES_BATCH_SIZE if is_pg else BATCH_SIZE
    total = len(rows)
    for start in range(0, total, chunk_size):
        batch = rows[start : start + chunk_size]
        if is_pg:
            session.execute(insert(model).values(batch))
        else:
            session.execute(insert(model), batch)
        if total >= 1000:
            done = min(start + chunk_size, total)
            print(f"    [{model.__tablename__}] {done:,}/{total:,} rows...", flush=True)


def _seed_teams(session: Session, raw_dir: Path) -> int:
    """Insert missing teams from teams_colors_logos.parquet."""
    df = pl.read_parquet(raw_dir / "teams/teams_colors_logos.parquet")
    existing = set(session.scalars(select(Team.team_abbr)).all())
    rows = [r for r in df.to_dicts() if r["team_abbr"] not in existing]
    if rows:
        _bulk_insert_chunks(session, Team, rows)
    return len(rows)


def _seed_players(session: Session, raw_dir: Path) -> int:
    """Insert missing players from players.parquet with Date parsing for birth_date."""
    cols = [
        "gsis_id",
        "display_name",
        "first_name",
        "last_name",
        "position",
        "position_group",
        "status",
        "birth_date",
        "height",
        "weight",
        "college_name",
        "jersey_number",
        "rookie_season",
        "last_season",
        "latest_team",
        "years_of_experience",
        "headshot",
        "draft_year",
        "draft_round",
        "draft_pick",
        "draft_team",
    ]
    df = pl.read_parquet(raw_dir / "players/players.parquet").select(cols).with_columns(
        pl.col("birth_date").str.to_date("%Y-%m-%d", strict=True).alias("birth_date")
    )
    all_rows = df.to_dicts()
    existing_map = {
        p.gsis_id: p for p in session.scalars(select(Player)).all()
    }
    new_rows = [r for r in all_rows if r["gsis_id"] not in existing_map]
    if new_rows:
        _bulk_insert_chunks(session, Player, new_rows)

    for r in all_rows:
        existing_p = existing_map.get(r["gsis_id"])
        if existing_p is not None:
            if (
                existing_p.latest_team != r["latest_team"]
                or existing_p.status != r["status"]
                or existing_p.last_season != r["last_season"]
                or existing_p.years_of_experience != r["years_of_experience"]
                or existing_p.jersey_number != r["jersey_number"]
            ):
                existing_p.latest_team = r["latest_team"]
                existing_p.status = r["status"]
                existing_p.last_season = r["last_season"]
                existing_p.years_of_experience = r["years_of_experience"]
                existing_p.jersey_number = r["jersey_number"]
    return len(new_rows)


def _seed_games(session: Session, raw_dir: Path, seasons: list[int]) -> int:
    """Upsert games for target seasons from schedules/games.parquet."""
    cols = [
        "game_id",
        "season",
        "game_type",
        "week",
        "gameday",
        "weekday",
        "gametime",
        "away_team",
        "home_team",
        "away_score",
        "home_score",
        "location",
        "result",
        "total",
        "overtime",
        "div_game",
        "roof",
        "surface",
        "temp",
        "wind",
        "away_qb_id",
        "home_qb_id",
        "away_qb_name",
        "home_qb_name",
        "away_coach",
        "home_coach",
        "stadium_id",
        "stadium",
    ]
    df = (
        pl.read_parquet(raw_dir / "schedules/games.parquet")
        .filter(pl.col("season").is_in(seasons))
        .select(cols)
        .with_columns(pl.col("gameday").str.to_date("%Y-%m-%d", strict=True).alias("gameday"))
    )
    all_rows = df.to_dicts()
    existing_map = {
        g.game_id: g
        for g in session.scalars(select(Game).where(Game.season.in_(seasons))).all()
    }
    new_rows = [r for r in all_rows if r["game_id"] not in existing_map]
    if new_rows:
        _bulk_insert_chunks(session, Game, new_rows)

    for r in all_rows:
        existing_g = existing_map.get(r["game_id"])
        if existing_g is not None:
            if (
                existing_g.away_score != r["away_score"]
                or existing_g.home_score != r["home_score"]
                or existing_g.result != r["result"]
                or existing_g.total != r["total"]
                or existing_g.overtime != r["overtime"]
            ):
                existing_g.away_score = r["away_score"]
                existing_g.home_score = r["home_score"]
                existing_g.result = r["result"]
                existing_g.total = r["total"]
                existing_g.overtime = r["overtime"]
    return len(new_rows)


def _seed_rosters_for_season(session: Session, raw_dir: Path, season: int) -> int:
    """Idempotently replace and insert season-level roster rows for one season."""
    session.execute(
        delete(PlayerSeasonRoster).where(PlayerSeasonRoster.season == season)
    )
    df = pl.read_parquet(raw_dir / f"weekly_rosters/roster_weekly_{season}.parquet")
    dedup = (
        df.filter(pl.col("gsis_id").is_not_null())
        .with_columns(
            pl.col("team").replace(LEGACY_TEAM_MAP).alias("team")
        )
        .sort("week")
        .unique(subset=["season", "gsis_id", "team"], keep="last")
        .select(
            [
                "season",
                "gsis_id",
                "team",
                "position",
                "jersey_number",
                "status",
                "full_name",
                "years_exp",
                pl.col("week").alias("last_week"),
                "game_type",
                "headshot_url",
            ]
        )
    )
    rows = dedup.to_dicts()
    if rows:
        _bulk_insert_chunks(session, PlayerSeasonRoster, rows)
    return len(rows)


def _seed_player_stats_for_season(session: Session, raw_dir: Path, season: int) -> int:
    """Idempotently replace and insert player weekly stats for one season."""
    session.execute(
        delete(PlayerWeeklyStat).where(PlayerWeeklyStat.season == season)
    )
    df = pl.read_parquet(
        raw_dir / f"weekly_player_stats/stats_player_week_{season}.parquet"
    ).select(PLAYER_STAT_COLUMNS)
    rows = df.to_dicts()
    if rows:
        _bulk_insert_chunks(session, PlayerWeeklyStat, rows)
    return len(rows)


def _seed_team_stats_for_season(session: Session, raw_dir: Path, season: int) -> int:
    """Idempotently replace and insert team weekly stats for one season."""
    session.execute(
        delete(TeamWeeklyStat).where(TeamWeeklyStat.season == season)
    )
    df = pl.read_parquet(
        raw_dir / f"weekly_team_stats/stats_team_week_{season}.parquet"
    ).select(TEAM_STAT_COLUMNS)
    rows = df.to_dicts()
    if rows:
        _bulk_insert_chunks(session, TeamWeeklyStat, rows)
    return len(rows)


def _seed_current_roster(session: Session, raw_dir: Path, season: int) -> int:
    """Replace current_rosters with the latest available week of roster_weekly_{season}."""
    df = pl.read_parquet(raw_dir / f"weekly_rosters/roster_weekly_{season}.parquet")
    if df.is_empty():
        return 0
    latest_week = int(df["week"].max())
    latest_df = (
        df.filter((pl.col("week") == latest_week) & pl.col("gsis_id").is_not_null())
        .with_columns(pl.col("team").replace(LEGACY_TEAM_MAP).alias("team"))
        .unique(subset=["gsis_id"], keep="last")
        .select(
            [
                "gsis_id",
                "season",
                "week",
                "team",
                "position",
                "status",
                "status_description_abbr",
                "full_name",
                "jersey_number",
                "headshot_url",
            ]
        )
    )
    session.execute(delete(CurrentRoster))
    rows = latest_df.to_dicts()
    if rows:
        _bulk_insert_chunks(session, CurrentRoster, rows)
    return len(rows)


def get_table_counts(session: Session) -> dict[str, int]:
    """Return current row counts for all 8 database tables."""
    models = [
        ("teams", Team),
        ("players", Player),
        ("games", Game),
        ("player_season_rosters", PlayerSeasonRoster),
        ("player_weekly_stats", PlayerWeeklyStat),
        ("team_weekly_stats", TeamWeeklyStat),
        ("current_rosters", CurrentRoster),
        ("ml_upcoming_predictions", MLUpcomingPrediction),
    ]
    return {
        name: int(session.scalar(select(func.count()).select_from(model)) or 0)
        for name, model in models
    }


def seed_all(
    engine: Engine,
    raw_dir: Path = DEFAULT_RAW_DIR,
    seasons: list[int] | None = None,
    reset: bool = False,
    current_roster_season: int | None = None,
) -> dict[str, int]:
    """Seed tables transactionally and idempotently, returning final row counts."""
    target_seasons = seasons or TARGET_SEASONS
    roster_snapshot_season = (
        current_roster_season
        if current_roster_season is not None
        else (LIVE_SEASON if LIVE_SEASON in target_seasons else max(target_seasons))
    )
    init_database(engine)
    session_factory = get_session_factory(engine)

    with session_factory() as session:
        try:
            if reset:
                # Delete child tables before parent tables to satisfy foreign keys.
                session.execute(delete(MLUpcomingPrediction))
                session.execute(delete(CurrentRoster))
                session.execute(delete(TeamWeeklyStat))
                session.execute(delete(PlayerWeeklyStat))
                session.execute(delete(PlayerSeasonRoster))
                session.execute(delete(Game))
                session.execute(delete(Player))
                session.execute(delete(Team))

            _seed_teams(session, raw_dir)
            _seed_players(session, raw_dir)
            _seed_games(session, raw_dir, target_seasons)

            for season in target_seasons:
                _seed_rosters_for_season(session, raw_dir, season)
                _seed_player_stats_for_season(session, raw_dir, season)
                _seed_team_stats_for_season(session, raw_dir, season)

            _seed_current_roster(session, raw_dir, roster_snapshot_season)
            session.commit()
        except Exception:
            session.rollback()
            raise

        return get_table_counts(session)


def main(argv: list[str] | None = None) -> int:
    """CLI entry point for seeding the database from local Parquet files."""
    parser = argparse.ArgumentParser(
        description="Seed NFL Analytics database from local 2015-2026 Parquet files."
    )
    parser.add_argument(
        "--raw-dir",
        type=Path,
        default=DEFAULT_RAW_DIR,
        help="Directory containing downloaded Parquet files.",
    )
    parser.add_argument(
        "--season",
        type=int,
        default=None,
        help="Optional single season to seed (2015-2026).",
    )
    parser.add_argument(
        "--include-2026",
        action="store_true",
        help="Include 2026 season alongside 2015-2025.",
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Clear all tables before seeding.",
    )
    args = parser.parse_args(argv)

    if args.season is not None:
        seasons = [args.season]
    elif args.include_2026:
        seasons = TARGET_SEASONS + [LIVE_SEASON]
    else:
        seasons = TARGET_SEASONS

    engine = create_db_engine()
    counts = seed_all(
        engine=engine,
        raw_dir=args.raw_dir,
        seasons=seasons,
        reset=args.reset,
    )

    print(f"Database seeded successfully ({engine.dialect.name}):")
    for table_name, count in counts.items():
        print(f"  - {table_name:24s}: {count:,} rows")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
