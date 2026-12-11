"""Chronological ML training, baseline comparison, and uncertainty estimation."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from app.ml.features import FEATURE_COLUMNS, TARGET_SPECS, build_target_dataset

TRAIN_SEASONS = list(range(2015, 2024))
TEST_SEASONS = [2024, 2025]

ML_LIMITATIONS: list[str] = [
    "Rolling 3-game and 5-game features use prior games with recorded statistics in player_weekly_stats, not confirmed snap-count appearances.",
    "Models are trained and evaluated only on active-usage games (attempts > 0, carries > 0, or targets > 0) with >= 5 prior qualifying games; predictions do not cover all rostered players or inactive/snap-only appearances.",
    "Box-score history cannot foresee in-game injuries, weather shifts, coaching game plans, or sudden depth-chart changes.",
    "Predictions are educational statistical estimates with wide uncertainty bounds, never guaranteed outcomes.",
]


def _evaluate_predictions(
    y_true: np.ndarray,
    y_pred: np.ndarray,
    baseline_mae: float | None = None,
) -> dict[str, Any]:
    """Compute MAE, RMSE, R2, empirical 80% error bounds, and baseline comparison."""
    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(math.sqrt(mean_squared_error(y_true, y_pred)))
    r2 = float(r2_score(y_true, y_pred))
    residuals = y_true - y_pred
    p10_err = float(np.percentile(residuals, 10))
    p90_err = float(np.percentile(residuals, 90))

    result: dict[str, Any] = {
        "mae": round(mae, 2),
        "rmse": round(rmse, 2),
        "r2": round(r2, 4),
        "residual_p10": round(p10_err, 2),
        "residual_p90": round(p90_err, 2),
    }
    if baseline_mae is not None:
        mae_diff = round(mae - baseline_mae, 2)
        result["beats_baseline"] = bool(mae < baseline_mae)
        result["mae_vs_baseline"] = mae_diff
        if mae >= baseline_mae:
            result["baseline_note"] = (
                f"Performed worse than or equal to simple baseline by {mae_diff:+.2f} MAE yards."
            )
        else:
            result["baseline_note"] = (
                f"Improved over simple baseline by {abs(mae_diff):.2f} MAE yards."
            )
    return result


def train_and_evaluate_target(
    target_name: str,
    pws_df: pd.DataFrame,
    tws_df: pd.DataFrame,
    games_df: pd.DataFrame,
    max_sample_predictions: int = 200,
) -> dict[str, Any]:
    """Train Baseline, LinearRegression, and RandomForest chronologically for one target."""
    spec = TARGET_SPECS[target_name]
    dataset = build_target_dataset(
        target_name=target_name,
        pws_df=pws_df,
        tws_df=tws_df,
        games_df=games_df,
    )

    train_df = dataset[dataset["season"].isin(TRAIN_SEASONS)].copy()
    test_df = dataset[dataset["season"].isin(TEST_SEASONS)].copy()

    if train_df.empty or test_df.empty:
        raise ValueError(
            f"Insufficient chronological split rows for {target_name}: "
            f"train={len(train_df)}, test={len(test_df)}"
        )

    X_train = train_df[FEATURE_COLUMNS].to_numpy(dtype=float)
    y_train = train_df[spec.target_col].to_numpy(dtype=float)
    X_test = test_df[FEATURE_COLUMNS].to_numpy(dtype=float)
    y_test = test_df[spec.target_col].to_numpy(dtype=float)

    # 1. Simple Baseline: player's prior-3-game rolling average.
    baseline_pred = test_df["rolling_3_yards"].to_numpy(dtype=float)
    baseline_metrics = _evaluate_predictions(y_test, baseline_pred, baseline_mae=None)
    baseline_mae = baseline_metrics["mae"]

    # 2. Linear Regression
    lin_pipe = Pipeline(
        [
            ("scaler", StandardScaler()),
            ("model", LinearRegression()),
        ]
    )
    lin_pipe.fit(X_train, y_train)
    lin_pred = lin_pipe.predict(X_test)
    lin_metrics = _evaluate_predictions(y_test, lin_pred, baseline_mae=baseline_mae)

    # 3. Random Forest Regressor (lightweight depth for Render 512 MB RAM compatibility)
    rf_model = RandomForestRegressor(
        n_estimators=100,
        max_depth=8,
        min_samples_leaf=10,
        random_state=42,
        n_jobs=1,
    )
    rf_model.fit(X_train, y_train)
    rf_pred = rf_model.predict(X_test)
    rf_metrics = _evaluate_predictions(y_test, rf_pred, baseline_mae=baseline_mae)

    feature_importances = sorted(
        [
            {"feature": col, "importance": round(float(imp), 4)}
            for col, imp in zip(FEATURE_COLUMNS, rf_model.feature_importances_)
        ],
        key=lambda item: item["importance"],
        reverse=True,
    )

    # Sample up to 100 holdout predictions per test season (2024 and 2025)
    # sorted deterministically by most recent gameday, game_id, and player_id.
    per_season_limit = max(1, max_sample_predictions // max(1, len(TEST_SEASONS)))
    season_slices = [
        test_df[test_df["season"] == yr]
        .sort_values(["gameday", "game_id", "player_id"], ascending=[False, False, True])
        .head(per_season_limit)
        for yr in sorted(TEST_SEASONS, reverse=True)
    ]
    sample_df = (
        pd.concat(season_slices)
        .sort_values(["gameday", "game_id", "player_id"], ascending=[False, False, True])
    )
    # Map test_df index positions to prediction array positions.
    pos_map = {idx: pos for pos, idx in enumerate(test_df.index)}

    sample_predictions: list[dict[str, Any]] = []
    for idx, row in sample_df.iterrows():
        pos = pos_map[idx]
        lin_val = round(float(lin_pred[pos]), 1)
        rf_val = round(float(rf_pred[pos]), 1)
        sample_predictions.append(
            {
                "player_id": row["player_id"],
                "player_name": row["player_display_name"],
                "position_group": row["position_group"],
                "season": int(row["season"]),
                "week": int(row["week"]),
                "gameday": row["gameday"].strftime("%Y-%m-%d"),
                "team": row["team"],
                "opponent_team": row["opponent_team"],
                "actual_yards": round(float(row[spec.target_col]), 1),
                "baseline_pred": round(float(baseline_pred[pos]), 1),
                "linear_regression_pred": lin_val,
                "random_forest_pred": rf_val,
                "rf_interval_low": round(rf_val + rf_metrics["residual_p10"], 1),
                "rf_interval_high": round(rf_val + rf_metrics["residual_p90"], 1),
            }
        )

    return {
        "target": target_name,
        "population_description": spec.population_description,
        "train_seasons": TRAIN_SEASONS,
        "test_seasons": TEST_SEASONS,
        "train_rows": int(len(train_df)),
        "test_rows": int(len(test_df)),
        "features": FEATURE_COLUMNS,
        "models": {
            "baseline_rolling_3": baseline_metrics,
            "linear_regression": lin_metrics,
            "random_forest": rf_metrics,
        },
        "feature_importances": feature_importances,
        "sample_predictions": sample_predictions,
    }


def run_all_models(
    pws_df: pd.DataFrame,
    tws_df: pd.DataFrame,
    games_df: pd.DataFrame,
) -> dict[str, Any]:
    """Train and evaluate all 3 position-specific yardage models chronologically."""
    targets_output: dict[str, Any] = {}
    for target_name in ("passing_yards", "rushing_yards", "receiving_yards"):
        targets_output[target_name] = train_and_evaluate_target(
            target_name=target_name,
            pws_df=pws_df,
            tws_df=tws_df,
            games_df=games_df,
        )

    return {
        "split_strategy": "Chronological split (Train: 2015-2023, Holdout Test: 2024-2025)",
        "limitations": ML_LIMITATIONS,
        "targets": targets_output,
    }
