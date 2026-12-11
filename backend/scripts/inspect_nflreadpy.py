"""Inspect nflreadpy datasets, schemas, and 2015-2025 coverage.

This script verifies the actual nflreadpy functions, columns, data types,
row counts, and season availability before designing any database schema.
It intentionally avoids loading full play-by-play data.
"""

import inspect
from pathlib import Path
import nflreadpy as nr
from nflreadpy.config import update_config

TARGET_SEASONS = list(range(2015, 2026))
CACHE_DIR = Path(__file__).resolve().parent.parent / "data" / "nflverse_cache"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

update_config(
    timeout=300,
    cache_mode="filesystem",
    cache_dir=CACHE_DIR,
    cache_duration=86400 * 365,
    verbose=True,
)


def print_section(title: str) -> None:
    """Print a clean section header."""
    print(f"\n{'=' * 70}")
    print(title)
    print(f"{'=' * 70}")


def inspect_dataframe(name: str, df) -> None:
    """Print shape, memory estimate, season coverage, and schema for a DataFrame."""
    print(f"\n--- {name} ---")
    print(f"Type: {type(df)}")
    print(f"Shape: {df.shape[0]:,} rows x {df.shape[1]} columns")

    if hasattr(df, "estimated_size"):
        size_mb = df.estimated_size("mb")
        print(f"Estimated in-memory size: {size_mb:.2f} MB")

    if "season" in df.columns:
        seasons = sorted([s for s in df["season"].unique().to_list() if s is not None])
        missing_target = [s for s in TARGET_SEASONS if s not in seasons]
        print(f"Seasons present: {seasons}")
        print(f"Missing target seasons (2015-2025): {missing_target}")

    print("Columns and types:")
    for col, dtype in df.schema.items():
        null_count = df[col].null_count()
        print(f"  - {col}: {dtype} (nulls: {null_count:,})")


def main() -> None:
    """Run dataset and schema checks."""
    print_section("1. NFLREADPY VERSION AND SIGNATURES")
    print("Inspecting historical NFL data: 2015-2025")

    loaders = [
        nr.load_teams,
        nr.load_players,
        nr.load_rosters,
        nr.load_player_stats,
        nr.load_team_stats,
        nr.load_schedules,
    ]
    for fn in loaders:
        print(f"{fn.__name__}{inspect.signature(fn)}")

    print_section("2. TEAMS AND PLAYERS MASTER TABLES")
    for label, fn in [("load_teams()", nr.load_teams), ("load_players()", nr.load_players)]:
        try:
            inspect_dataframe(label, fn())
        except Exception as exc:
            print(f"\n[ERROR] {label} failed: {exc}")

    print_section("3. SCHEDULES (2015-2025)")
    try:
        schedules_df = nr.load_schedules(seasons=TARGET_SEASONS)
        inspect_dataframe("load_schedules(2015-2025)", schedules_df)
        if "game_type" in schedules_df.columns:
            sb_games = schedules_df.filter(schedules_df["game_type"] == "SB")
            cols = [
                c
                for c in [
                    "season",
                    "game_id",
                    "gameday",
                    "away_team",
                    "away_score",
                    "home_team",
                    "home_score",
                ]
                if c in sb_games.columns
            ]
            print("\nSuper Bowl games found in schedules:")
            print(sb_games.select(cols).sort("season"))
    except Exception as exc:
        print(f"\n[ERROR] load_schedules failed: {exc}")

    print_section("4. ROSTERS (2015-2025)")
    try:
        rosters_df = nr.load_rosters(seasons=TARGET_SEASONS)
        inspect_dataframe("load_rosters(2015-2025)", rosters_df)
    except Exception as exc:
        print(f"\n[ERROR] load_rosters failed: {exc}")

    print_section("5. PLAYER STATS - WEEKLY & SEASONAL (2015-2025)")
    for level in ["week", "reg", "post"]:
        try:
            df = nr.load_player_stats(seasons=TARGET_SEASONS, summary_level=level)
            inspect_dataframe(f"load_player_stats(2015-2025, {level})", df)
        except Exception as exc:
            print(f"\n[ERROR] load_player_stats({level}) failed: {exc}")

    print_section("6. TEAM STATS - WEEKLY & SEASONAL (2015-2025)")
    for level in ["week", "reg", "post"]:
        try:
            df = nr.load_team_stats(seasons=TARGET_SEASONS, summary_level=level)
            inspect_dataframe(f"load_team_stats(2015-2025, {level})", df)
        except Exception as exc:
            print(f"\n[ERROR] load_team_stats({level}) failed: {exc}")


if __name__ == "__main__":
    main()
