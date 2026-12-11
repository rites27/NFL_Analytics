"""Chronological, leakage-free feature engineering for NFL yardage prediction.

All rolling features use previous games with recorded statistics in
player_weekly_stats (not confirmed snap-count appearances).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any
import pandas as pd


@dataclass(frozen=True)
class TargetSpec:
    """Configuration for a position-specific yardage prediction task."""

    name: str
    target_col: str
    position_groups: tuple[str, ...]
    usage_col: str
    td_col: str
    opp_allowed_col: str
    population_description: str


TARGET_SPECS: dict[str, TargetSpec] = {
    "passing_yards": TargetSpec(
        name="passing_yards",
        target_col="passing_yards",
        position_groups=("QB",),
        usage_col="attempts",
        td_col="passing_tds",
        opp_allowed_col="opp_rolling_5_pass_allowed",
        population_description="QBs with attempts > 0 in REG games and >= 5 prior qualifying games",
    ),
    "rushing_yards": TargetSpec(
        name="rushing_yards",
        target_col="rushing_yards",
        position_groups=("RB",),
        usage_col="carries",
        td_col="rushing_tds",
        opp_allowed_col="opp_rolling_5_rush_allowed",
        population_description="RBs with carries > 0 in REG games and >= 5 prior qualifying games",
    ),
    "receiving_yards": TargetSpec(
        name="receiving_yards",
        target_col="receiving_yards",
        position_groups=("WR", "TE"),
        usage_col="targets",
        td_col="receiving_tds",
        opp_allowed_col="opp_rolling_5_rec_allowed",
        population_description="WRs/TEs with targets > 0 in REG games and >= 5 prior qualifying games",
    ),
}

FEATURE_COLUMNS: list[str] = [
    "rolling_3_yards",
    "rolling_5_yards",
    "rolling_3_usage",
    "rolling_3_tds",
    "season_expanding_avg_yards",
    "opp_rolling_5_allowed",
    "is_home",
    "div_game",
    "is_indoor",
    "week",
]


def compute_opponent_defensive_rolling(
    tws_df: pd.DataFrame,
    games_df: pd.DataFrame,
) -> pd.DataFrame:
    """Compute shifted prior-5-game rolling yards allowed per defensive team.

    In team_weekly_stats, each row records `team` offensive yards against
    `opponent_team`. Therefore, `opponent_team` is the defense that allowed
    those yards. Sorting strictly by (def_team, gameday, game_id) and shifting
    by 1 guarantees current-game stats never enter opponent features.
    """
    reg_tws = tws_df[tws_df["season_type"] == "REG"].copy()
    game_dates = games_df[["game_id", "gameday"]].drop_duplicates("game_id")
    merged = reg_tws.merge(game_dates, on="game_id", how="inner")
    merged["gameday"] = pd.to_datetime(merged["gameday"])

    # Aggregate in case of any duplicate team-game rows; rename opponent_team -> def_team.
    def_games = (
        merged.groupby(["opponent_team", "game_id", "gameday"], as_index=False)
        .agg(
            pass_allowed=("passing_yards", "sum"),
            rush_allowed=("rushing_yards", "sum"),
            rec_allowed=("receiving_yards", "sum"),
        )
        .rename(columns={"opponent_team": "def_team"})
        .sort_values(["def_team", "gameday", "game_id"])
        .reset_index(drop=True)
    )

    grp = def_games.groupby("def_team", sort=False)
    def_games["opp_rolling_5_pass_allowed"] = grp["pass_allowed"].transform(
        lambda s: s.shift(1).rolling(5, min_periods=3).mean()
    )
    def_games["opp_rolling_5_rush_allowed"] = grp["rush_allowed"].transform(
        lambda s: s.shift(1).rolling(5, min_periods=3).mean()
    )
    def_games["opp_rolling_5_rec_allowed"] = grp["rec_allowed"].transform(
        lambda s: s.shift(1).rolling(5, min_periods=3).mean()
    )

    return def_games[
        [
            "game_id",
            "def_team",
            "opp_rolling_5_pass_allowed",
            "opp_rolling_5_rush_allowed",
            "opp_rolling_5_rec_allowed",
        ]
    ]


def build_target_dataset(
    target_name: str,
    pws_df: pd.DataFrame,
    tws_df: pd.DataFrame,
    games_df: pd.DataFrame,
) -> pd.DataFrame:
    """Build leakage-free, chronologically ordered feature DataFrame for a target.

    - rolling_3_yards requires at least 3 previous qualifying games (min_periods=3).
    - rolling_5_yards requires at least 5 previous qualifying games (min_periods=5).
    - Rows with unavailable rolling features are dropped (never zero-filled).
    """
    if target_name not in TARGET_SPECS:
        raise ValueError(f"Unsupported target: {target_name}")
    spec = TARGET_SPECS[target_name]

    eligible = pws_df[
        (pws_df["season_type"] == "REG")
        & (pws_df["player_id"].notna())
        & (pws_df["position_group"].isin(spec.position_groups))
        & (pws_df[spec.usage_col] > 0)
    ].copy()

    game_cols = games_df[
        ["game_id", "gameday", "home_team", "away_team", "div_game", "roof"]
    ].drop_duplicates("game_id")
    df = eligible.merge(game_cols, on="game_id", how="inner")
    df["gameday"] = pd.to_datetime(df["gameday"])

    # Sort strictly by (player_id, gameday, game_id) for chronological integrity.
    df = df.sort_values(["player_id", "gameday", "game_id"]).reset_index(drop=True)

    player_grp = df.groupby("player_id", sort=False)
    df["rolling_3_yards"] = player_grp[spec.target_col].transform(
        lambda s: s.shift(1).rolling(3, min_periods=3).mean()
    )
    df["rolling_5_yards"] = player_grp[spec.target_col].transform(
        lambda s: s.shift(1).rolling(5, min_periods=5).mean()
    )
    df["rolling_3_usage"] = player_grp[spec.usage_col].transform(
        lambda s: s.shift(1).rolling(3, min_periods=3).mean()
    )
    df["rolling_3_tds"] = player_grp[spec.td_col].transform(
        lambda s: s.shift(1).rolling(3, min_periods=3).mean()
    )

    season_grp = df.groupby(["player_id", "season"], sort=False)
    # Within a season, shift(1) then expanding mean; fallback to rolling_3_yards for Week 1.
    df["season_expanding_avg_yards"] = season_grp[spec.target_col].transform(
        lambda s: s.shift(1).expanding(min_periods=1).mean()
    )
    df["season_expanding_avg_yards"] = df["season_expanding_avg_yards"].fillna(
        df["rolling_3_yards"]
    )

    opp_rolling = compute_opponent_defensive_rolling(tws_df=tws_df, games_df=games_df)
    df = df.merge(
        opp_rolling,
        left_on=["game_id", "opponent_team"],
        right_on=["game_id", "def_team"],
        how="left",
    )
    df["opp_rolling_5_allowed"] = df[spec.opp_allowed_col]

    df["is_home"] = (df["team"] == df["home_team"]).astype(int)
    df["div_game"] = df["div_game"].fillna(0).astype(int)
    df["is_indoor"] = df["roof"].isin(["dome", "closed"]).astype(int)
    df["week"] = df["week"].astype(int)

    # Drop rows with any unavailable rolling feature (never impute with zero).
    required_cols = FEATURE_COLUMNS + [spec.target_col]
    df = df.dropna(subset=required_cols).reset_index(drop=True)

    keep_cols = [
        "player_id",
        "player_display_name",
        "position_group",
        "season",
        "gameday",
        "game_id",
        "team",
        "opponent_team",
        spec.target_col,
    ] + FEATURE_COLUMNS
    return df[keep_cols]


def select_next_upcoming_games(
    games_df: pd.DataFrame,
    reference_date: str | None = None,
) -> tuple[int | None, int | None, pd.DataFrame]:
    """Select the earliest valid upcoming REG week and its scheduled games.

    Excludes completed games, null gamedays, invalid self-matchups, and games
    whose gameday is before reference_date (e.g., postponed past games).
    """
    df = games_df.copy()
    df["gameday_dt"] = pd.to_datetime(df["gameday"], errors="coerce")

    ref_dt = (
        pd.to_datetime(reference_date)
        if reference_date is not None
        else pd.Timestamp.now("UTC").tz_localize(None).normalize()
    )

    upcoming = df[
        (df["game_type"] == "REG")
        & (df["home_score"].isna())
        & (df["away_score"].isna())
        & (df["gameday_dt"].notna())
        & (df["gameday_dt"] >= ref_dt)
        & (df["home_team"] != df["away_team"])
    ].copy()

    if upcoming.empty:
        return None, None, upcoming

    latest_season = int(upcoming["season"].max())
    season_upcoming = upcoming[upcoming["season"] == latest_season]
    target_week = int(season_upcoming["week"].min())
    week_games = season_upcoming[season_upcoming["week"] == target_week].copy()
    return latest_season, target_week, week_games


def build_upcoming_features(
    target_name: str,
    pws_df: pd.DataFrame,
    tws_df: pd.DataFrame,
    games_df: pd.DataFrame,
    current_rosters_df: pd.DataFrame,
    reference_date: str | None = None,
) -> pd.DataFrame:
    """Build exact-parity pre-game features for active players in the next upcoming week.

    Uses the exact same rolling windows and minimum history rules as
    build_target_dataset:
    - Player: >= 5 prior qualifying REG games (rolling_5_yards, rolling_3_yards).
    - Opponent defense: >= 3 prior completed REG games (rolling 5 allowed).
    - Active players: current_rosters status == 'ACT' matching target positions.
    """
    if target_name not in TARGET_SPECS:
        raise ValueError(f"Unsupported target: {target_name}")
    spec = TARGET_SPECS[target_name]

    target_season, target_week, week_games = select_next_upcoming_games(
        games_df=games_df,
        reference_date=reference_date,
    )
    if target_season is None or week_games.empty:
        return pd.DataFrame()

    min_upcoming_dt = pd.to_datetime(week_games["gameday"]).min()

    # Strictly completed REG games strictly before the upcoming week's gameday.
    completed_games = games_df[
        (games_df["game_type"] == "REG")
        & (games_df["home_score"].notna())
        & (games_df["away_score"].notna())
    ].copy()
    completed_games["gameday_dt"] = pd.to_datetime(completed_games["gameday"])
    completed_games = completed_games[
        completed_games["gameday_dt"] < min_upcoming_dt
    ].copy()
    completed_game_ids = set(completed_games["game_id"].tolist())

    # Build team -> upcoming game lookup for target_week (bye teams absent).
    team_schedule_rows: list[dict[str, Any]] = []
    for _, g in week_games.iterrows():
        is_indoor = 1 if g["roof"] in ("dome", "closed") else 0
        div_game = int(g["div_game"]) if pd.notna(g["div_game"]) else 0
        team_schedule_rows.append(
            {
                "team": g["home_team"],
                "opponent_team": g["away_team"],
                "game_id": g["game_id"],
                "gameday": g["gameday"],
                "is_home": 1,
                "div_game": div_game,
                "is_indoor": is_indoor,
            }
        )
        team_schedule_rows.append(
            {
                "team": g["away_team"],
                "opponent_team": g["home_team"],
                "game_id": g["game_id"],
                "gameday": g["gameday"],
                "is_home": 0,
                "div_game": div_game,
                "is_indoor": is_indoor,
            }
        )
    sched_df = pd.DataFrame(team_schedule_rows)

    # Filter current_rosters to verified active ('ACT') players in target positions.
    active = current_rosters_df[
        (current_rosters_df["status"] == "ACT")
        & (current_rosters_df["position"].isin(spec.position_groups))
        & (current_rosters_df["gsis_id"].notna())
    ].copy()
    active = active.merge(sched_df, on="team", how="inner")
    if active.empty:
        return pd.DataFrame()

    # Player historical qualifying REG games strictly before upcoming week.
    hist_pws = pws_df[
        (pws_df["season_type"] == "REG")
        & (pws_df["player_id"].isin(active["gsis_id"].tolist()))
        & (pws_df["game_id"].isin(completed_game_ids))
        & (pws_df[spec.usage_col] > 0)
    ].copy()
    if hist_pws.empty:
        return pd.DataFrame()

    hist_pws = hist_pws.merge(
        completed_games[["game_id", "gameday_dt"]], on="game_id", how="inner"
    ).sort_values(["player_id", "gameday_dt", "game_id"])

    # Compute player prior rolling features (requires >= 5 qualifying prior games).
    player_stats_rows: list[dict[str, Any]] = []
    for pid, grp in hist_pws.groupby("player_id", sort=False):
        if len(grp) < 5:
            continue
        last_3 = grp.tail(3)
        last_5 = grp.tail(5)
        r3_yards = float(last_3[spec.target_col].mean())
        r5_yards = float(last_5[spec.target_col].mean())
        r3_usage = float(last_3[spec.usage_col].mean())
        r3_tds = float(last_3[spec.td_col].mean())

        cur_season_grp = grp[grp["season"] == target_season]
        season_exp = (
            float(cur_season_grp[spec.target_col].mean())
            if not cur_season_grp.empty
            else r3_yards
        )
        player_stats_rows.append(
            {
                "player_id": pid,
                "rolling_3_yards": r3_yards,
                "rolling_5_yards": r5_yards,
                "rolling_3_usage": r3_usage,
                "rolling_3_tds": r3_tds,
                "season_expanding_avg_yards": season_exp,
            }
        )

    if not player_stats_rows:
        return pd.DataFrame()
    player_feat_df = pd.DataFrame(player_stats_rows)

    # Opponent defensive rolling 5 games allowed (requires >= 3 completed REG games).
    opp_col_map = {
        "passing_yards": "passing_yards",
        "rushing_yards": "rushing_yards",
        "receiving_yards": "receiving_yards",
    }
    hist_tws = tws_df[
        (tws_df["season_type"] == "REG")
        & (tws_df["game_id"].isin(completed_game_ids))
    ].copy()
    hist_tws = hist_tws.merge(
        completed_games[["game_id", "gameday_dt"]], on="game_id", how="inner"
    )
    def_games = (
        hist_tws.groupby(["opponent_team", "game_id", "gameday_dt"], as_index=False)
        .agg(allowed=(opp_col_map[spec.name], "sum"))
        .rename(columns={"opponent_team": "def_team"})
        .sort_values(["def_team", "gameday_dt", "game_id"])
    )
    opp_rows: list[dict[str, Any]] = []
    for def_team, grp in def_games.groupby("def_team", sort=False):
        if len(grp) < 3:
            continue
        opp_rows.append(
            {
                "opponent_team": def_team,
                "opp_rolling_5_allowed": float(grp.tail(5)["allowed"].mean()),
            }
        )
    if not opp_rows:
        return pd.DataFrame()
    opp_feat_df = pd.DataFrame(opp_rows)

    merged = (
        active.rename(columns={"gsis_id": "player_id", "position": "position_group"})
        .merge(player_feat_df, on="player_id", how="inner")
        .merge(opp_feat_df, on="opponent_team", how="inner")
    )
    if merged.empty:
        return pd.DataFrame()

    merged["season"] = target_season
    merged["week"] = target_week
    merged["player_name"] = merged["full_name"].fillna(merged["player_id"])

    keep = [
        "player_id",
        "player_name",
        "position_group",
        "team",
        "opponent_team",
        "season",
        "gameday",
    ] + FEATURE_COLUMNS
    return merged[keep].reset_index(drop=True)
