"""Production Linear Regression training and upcoming match prediction writer."""

from __future__ import annotations

from datetime import date, datetime, timezone
import json
from pathlib import Path
from typing import Any

import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler
from sqlalchemy import Engine, delete, insert

from app.database import get_session_factory
from app.ml.constants import UPCOMING_DISCLAIMER
from app.ml.features import (
    FEATURE_COLUMNS,
    TARGET_SPECS,
    build_target_dataset,
    build_upcoming_features,
    select_next_upcoming_games,
)
from app.models.nfl import MLUpcomingPrediction

DEFAULT_ML_RESULTS_PATH = Path(__file__).resolve().parent / "artifacts" / "ml_results.json"


def load_holdout_residuals(
    ml_results_path: Path = DEFAULT_ML_RESULTS_PATH,
) -> dict[str, tuple[float, float]]:
    """Load (residual_p10, residual_p90) for linear_regression from ml_results.json."""
    if not ml_results_path.exists():
        raise FileNotFoundError(
            f"Historical ML evaluation artifact not found at {ml_results_path}. "
            "Run scripts/run_ml_analysis.py first."
        )
    data = json.loads(ml_results_path.read_text(encoding="utf-8"))
    residuals: dict[str, tuple[float, float]] = {}
    for target_name in TARGET_SPECS:
        lr_metrics = (
            data.get("targets", {})
            .get(target_name, {})
            .get("models", {})
            .get("linear_regression")
        )
        if not lr_metrics:
            raise ValueError(f"Missing linear_regression metrics for {target_name}")
        residuals[target_name] = (
            float(lr_metrics["residual_p10"]),
            float(lr_metrics["residual_p90"]),
        )
    return residuals


def compute_prediction_interval(
    raw_pred: float,
    residual_p10: float,
    residual_p90: float,
) -> tuple[float, float, float]:
    """Return (predicted_yards, range_low, range_high) with negative yards clamped to 0."""
    pred_clamped = max(0.0, round(float(raw_pred), 1))
    low = max(0.0, round(float(raw_pred) + float(residual_p10), 1))
    high = max(low, round(float(raw_pred) + float(residual_p90), 1))
    return pred_clamped, low, high


def _parse_gameday(val: Any) -> date:
    """Convert string/Timestamp/date value to a Python datetime.date."""
    if isinstance(val, date) and not isinstance(val, datetime):
        return val
    return pd.to_datetime(val).date()


def generate_upcoming_predictions(
    pws_df: pd.DataFrame,
    tws_df: pd.DataFrame,
    games_df: pd.DataFrame,
    current_rosters_df: pd.DataFrame,
    residuals: dict[str, tuple[float, float]] | None = None,
    reference_date: str | None = None,
) -> dict[str, Any]:
    """Train Linear Regression on completed 2015-2026 REG games and predict upcoming week."""
    residual_map = residuals if residuals is not None else load_holdout_residuals()

    target_season, target_week, week_games = select_next_upcoming_games(
        games_df=games_df,
        reference_date=reference_date,
    )
    if target_season is None or week_games.empty:
        return {
            "season": None,
            "week": None,
            "train_counts": {},
            "prediction_counts": {},
            "rows": [],
        }

    min_upcoming_dt = pd.to_datetime(week_games["gameday"]).min()

    # Strictly filter training games to completed REG games before the upcoming week.
    completed_games = games_df[
        (games_df["game_type"] == "REG")
        & (games_df["home_score"].notna())
        & (games_df["away_score"].notna())
    ].copy()
    completed_games["gameday_dt"] = pd.to_datetime(completed_games["gameday"])
    completed_games = completed_games[
        completed_games["gameday_dt"] < min_upcoming_dt
    ].copy()
    completed_ids = set(completed_games["game_id"].tolist())

    completed_pws = pws_df[pws_df["game_id"].isin(completed_ids)].copy()
    completed_tws = tws_df[tws_df["game_id"].isin(completed_ids)].copy()

    generated_at = datetime.now(timezone.utc)
    all_rows: list[dict[str, Any]] = []
    train_counts: dict[str, int] = {}
    prediction_counts: dict[str, int] = {}

    for target_name, spec in TARGET_SPECS.items():
        train_df = build_target_dataset(
            target_name=target_name,
            pws_df=completed_pws,
            tws_df=completed_tws,
            games_df=completed_games,
        )
        train_counts[target_name] = int(len(train_df))

        if train_df.empty:
            prediction_counts[target_name] = 0
            continue

        upcoming_df = build_upcoming_features(
            target_name=target_name,
            pws_df=completed_pws,
            tws_df=completed_tws,
            games_df=games_df,
            current_rosters_df=current_rosters_df,
            reference_date=reference_date,
        )
        if upcoming_df.empty:
            prediction_counts[target_name] = 0
            continue

        pipeline = Pipeline(
            [
                ("scaler", StandardScaler()),
                ("model", LinearRegression()),
            ]
        )
        X_train = train_df[FEATURE_COLUMNS].to_numpy(dtype=float)
        y_train = train_df[spec.target_col].to_numpy(dtype=float)
        pipeline.fit(X_train, y_train)

        X_pred = upcoming_df[FEATURE_COLUMNS].to_numpy(dtype=float)
        raw_preds = pipeline.predict(X_pred)
        p10, p90 = residual_map[target_name]

        for idx, row in upcoming_df.iterrows():
            pred_yds, low_yds, high_yds = compute_prediction_interval(
                raw_pred=float(raw_preds[idx]),
                residual_p10=p10,
                residual_p90=p90,
            )
            all_rows.append(
                {
                    "player_id": str(row["player_id"]),
                    "player_name": str(row["player_name"]),
                    "position_group": str(row["position_group"]),
                    "team": str(row["team"]),
                    "opponent_team": str(row["opponent_team"]),
                    "season": int(row["season"]),
                    "week": int(row["week"]),
                    "gameday": _parse_gameday(row["gameday"]),
                    "is_home": int(row["is_home"]),
                    "is_indoor": int(row["is_indoor"]),
                    "target": target_name,
                    "model_name": "linear_regression",
                    "recent_3_avg": round(float(row["rolling_3_yards"]), 1),
                    "recent_5_avg": round(float(row["rolling_5_yards"]), 1),
                    "opp_5_allowed_avg": round(float(row["opp_rolling_5_allowed"]), 1),
                    "predicted_yards": pred_yds,
                    "range_low": low_yds,
                    "range_high": high_yds,
                    "updated_at": generated_at,
                }
            )
        prediction_counts[target_name] = int(len(upcoming_df))

    return {
        "season": target_season,
        "week": target_week,
        "updated_at": generated_at,
        "train_counts": train_counts,
        "prediction_counts": prediction_counts,
        "rows": all_rows,
    }


def save_upcoming_predictions(engine: Engine, rows: list[dict[str, Any]]) -> int:
    """Transactionally replace ml_upcoming_predictions without touching historical tables."""
    session_factory = get_session_factory(engine)
    with session_factory() as session:
        try:
            session.execute(delete(MLUpcomingPrediction))
            if rows:
                for start in range(0, len(rows), 1000):
                    session.execute(
                        insert(MLUpcomingPrediction), rows[start : start + 1000]
                    )
            session.commit()
        except Exception:
            session.rollback()
            raise
    return len(rows)
