"""Historical statistical analysis across NFL seasons 2015-2025."""

from __future__ import annotations

from typing import Any
import pandas as pd


def safe_pct(numerator: float, denominator: float) -> float | None:
    """Compute percentage (num / den * 100); returns None if denominator <= 0."""
    if denominator is None or denominator <= 0:
        return None
    return round((float(numerator) / float(denominator)) * 100.0, 2)


def safe_ratio(numerator: float, denominator: float) -> float | None:
    """Compute ratio (num / den); returns None if denominator <= 0."""
    if denominator is None or denominator <= 0:
        return None
    return round(float(numerator) / float(denominator), 2)


def _distribution_summary(series: pd.Series) -> dict[str, float | int]:
    """Return count, mean, median, std, p25, and p75 for a numeric Series."""
    clean = series.dropna()
    if clean.empty:
        return {"count": 0, "mean": 0.0, "median": 0.0, "std": 0.0, "p25": 0.0, "p75": 0.0}
    return {
        "count": int(len(clean)),
        "mean": round(float(clean.mean()), 2),
        "median": round(float(clean.median()), 2),
        "std": round(float(clean.std(ddof=1)) if len(clean) > 1 else 0.0, 2),
        "p25": round(float(clean.quantile(0.25)), 2),
        "p75": round(float(clean.quantile(0.75)), 2),
    }


def compute_historical_analysis(
    pws_df: pd.DataFrame,
    tws_df: pd.DataFrame,
    games_df: pd.DataFrame,
) -> dict[str, Any]:
    """Compute 2015-2025 league, venue, and position-specific statistical summaries."""
    reg_games = games_df[
        (games_df["game_type"] == "REG")
        & games_df["home_score"].notna()
        & games_df["away_score"].notna()
    ].copy()

    reg_tws = tws_df[tws_df["season_type"] == "REG"].copy()
    reg_pws = pws_df[
        (pws_df["season_type"] == "REG") & pws_df["player_id"].notna()
    ].copy()

    # 1. Season-by-season league scoring & offense trends
    tws_by_season = (
        reg_tws.groupby("season", as_index=False)
        .agg(
            team_games=("game_id", "count"),
            avg_passing_yards=("passing_yards", "mean"),
            avg_rushing_yards=("rushing_yards", "mean"),
        )
        .sort_values("season")
    )
    games_by_season = (
        reg_games.groupby("season", as_index=False)
        .agg(
            games_played=("game_id", "count"),
            avg_total_points=("total", "mean"),
        )
        .sort_values("season")
    )
    season_trends_df = games_by_season.merge(tws_by_season, on="season", how="left")
    season_trends = [
        {
            "season": int(r["season"]),
            "games_played": int(r["games_played"]),
            "avg_total_points": round(float(r["avg_total_points"]), 2),
            "avg_team_passing_yards": round(float(r["avg_passing_yards"]), 2),
            "avg_team_rushing_yards": round(float(r["avg_rushing_yards"]), 2),
        }
        for _, r in season_trends_df.iterrows()
    ]

    # 2. Home vs Away win rates (including ties)
    completed_count = int(len(reg_games))
    home_wins = int((reg_games["home_score"] > reg_games["away_score"]).sum())
    away_wins = int((reg_games["away_score"] > reg_games["home_score"]).sum())
    ties = int((reg_games["home_score"] == reg_games["away_score"]).sum())
    home_win_rate = (
        round((home_wins + 0.5 * ties) / completed_count, 4) if completed_count > 0 else None
    )
    away_win_rate = (
        round((away_wins + 0.5 * ties) / completed_count, 4) if completed_count > 0 else None
    )

    # 3. Indoor (dome/closed) vs Outdoor (outdoors/open) scoring categories
    indoor_games = reg_games[reg_games["roof"].isin(["dome", "closed"])]
    outdoor_games = reg_games[reg_games["roof"].isin(["outdoors", "open"])]

    venue_comparison = {
        "completed_reg_games": completed_count,
        "home_wins": home_wins,
        "away_wins": away_wins,
        "ties": ties,
        "home_win_rate": home_win_rate,
        "away_win_rate": away_win_rate,
        "indoor_games": int(len(indoor_games)),
        "indoor_avg_total_points": (
            round(float(indoor_games["total"].mean()), 2) if len(indoor_games) > 0 else None
        ),
        "outdoor_games": int(len(outdoor_games)),
        "outdoor_avg_total_points": (
            round(float(outdoor_games["total"].mean()), 2) if len(outdoor_games) > 0 else None
        ),
    }

    # 4. Position-specific efficiency & distributions (active usage rows in REG)
    qb_rows = reg_pws[(reg_pws["position_group"] == "QB") & (reg_pws["attempts"] > 0)]
    rb_rows = reg_pws[(reg_pws["position_group"] == "RB") & (reg_pws["carries"] > 0)]
    wr_rows = reg_pws[(reg_pws["position_group"] == "WR") & (reg_pws["targets"] > 0)]
    te_rows = reg_pws[(reg_pws["position_group"] == "TE") & (reg_pws["targets"] > 0)]

    position_analytics = {
        "QB": {
            "sample_description": "QB REG games with attempts > 0",
            "passing_yards_dist": _distribution_summary(qb_rows["passing_yards"]),
            "yards_per_attempt": safe_ratio(qb_rows["passing_yards"].sum(), qb_rows["attempts"].sum()),
            "td_pct": safe_pct(qb_rows["passing_tds"].sum(), qb_rows["attempts"].sum()),
            "int_pct": safe_pct(qb_rows["passing_interceptions"].sum(), qb_rows["attempts"].sum()),
            "completion_pct": safe_pct(qb_rows["completions"].sum(), qb_rows["attempts"].sum()),
        },
        "RB": {
            "sample_description": "RB REG games with carries > 0",
            "rushing_yards_dist": _distribution_summary(rb_rows["rushing_yards"]),
            "yards_per_carry": safe_ratio(rb_rows["rushing_yards"].sum(), rb_rows["carries"].sum()),
        },
        "WR": {
            "sample_description": "WR REG games with targets > 0",
            "receiving_yards_dist": _distribution_summary(wr_rows["receiving_yards"]),
            "yards_per_target": safe_ratio(wr_rows["receiving_yards"].sum(), wr_rows["targets"].sum()),
            "yards_per_reception": safe_ratio(
                wr_rows["receiving_yards"].sum(), wr_rows["receptions"].sum()
            ),
            "catch_rate_pct": safe_pct(wr_rows["receptions"].sum(), wr_rows["targets"].sum()),
        },
        "TE": {
            "sample_description": "TE REG games with targets > 0",
            "receiving_yards_dist": _distribution_summary(te_rows["receiving_yards"]),
            "yards_per_target": safe_ratio(te_rows["receiving_yards"].sum(), te_rows["targets"].sum()),
            "yards_per_reception": safe_ratio(
                te_rows["receiving_yards"].sum(), te_rows["receptions"].sum()
            ),
            "catch_rate_pct": safe_pct(te_rows["receptions"].sum(), te_rows["targets"].sum()),
        },
    }

    formulas = {
        "td_pct": "(passing_tds / attempts) * 100 when attempts > 0 else None",
        "int_pct": "(passing_interceptions / attempts) * 100 when attempts > 0 else None",
        "catch_rate_pct": "(receptions / targets) * 100 when targets > 0 else None",
        "home_win_rate": "(home_wins + 0.5 * ties) / completed_reg_games",
        "indoor_categories": "indoor = roof in ('dome', 'closed'); outdoor = roof in ('outdoors', 'open')",
    }

    return {
        "seasons_covered": sorted(int(s) for s in reg_games["season"].unique()),
        "season_trends": season_trends,
        "venue_comparison": venue_comparison,
        "position_analytics": position_analytics,
        "formulas": formulas,
    }
