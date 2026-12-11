"""Run offline historical statistical analysis and chronological ML evaluation.

Reads from the seeded database (without modifying it) and writes lightweight
JSON artifacts to backend/app/ml/artifacts/ for low-memory API serving.
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import pandas as pd

from app.database import create_db_engine
from app.ml.analysis import compute_historical_analysis
from app.ml.models import run_all_models

DEFAULT_ARTIFACTS_DIR = BACKEND_DIR / "app" / "ml" / "artifacts"


def load_dataframes_from_db(engine) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Load player_weekly_stats, team_weekly_stats, and games via SQLAlchemy."""
    pws_query = """
        SELECT player_id, player_display_name, position_group, season, week,
               season_type, game_id, team, opponent_team,
               completions, attempts, passing_yards, passing_tds, passing_interceptions,
               carries, rushing_yards, rushing_tds,
               receptions, targets, receiving_yards, receiving_tds
        FROM player_weekly_stats
    """
    tws_query = """
        SELECT season, week, season_type, game_id, team, opponent_team,
               passing_yards, rushing_yards, receiving_yards
        FROM team_weekly_stats
    """
    games_query = """
        SELECT game_id, season, game_type, week, gameday,
               home_team, away_team, home_score, away_score, total,
               div_game, roof
        FROM games
    """
    with engine.connect() as conn:
        pws_df = pd.read_sql(pws_query, conn)
        tws_df = pd.read_sql(tws_query, conn)
        games_df = pd.read_sql(games_query, conn)
    return pws_df, tws_df, games_df


def main() -> int:
    """Run statistical analysis and ML training, saving JSON artifacts."""
    engine = create_db_engine()
    pws_df, tws_df, games_df = load_dataframes_from_db(engine)

    generated_at = datetime.now(timezone.utc).isoformat()
    analysis_summary = compute_historical_analysis(pws_df, tws_df, games_df)
    analysis_summary["generated_at"] = generated_at

    ml_results = run_all_models(pws_df, tws_df, games_df)
    ml_results["generated_at"] = generated_at

    DEFAULT_ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    analysis_path = DEFAULT_ARTIFACTS_DIR / "analysis_summary.json"
    ml_path = DEFAULT_ARTIFACTS_DIR / "ml_results.json"

    analysis_path.write_text(json.dumps(analysis_summary, indent=2), encoding="utf-8")
    ml_path.write_text(json.dumps(ml_results, indent=2), encoding="utf-8")

    print(f"Saved historical analysis to {analysis_path}")
    print(f"Saved ML evaluation results to {ml_path}")
    for target_name, t_data in ml_results["targets"].items():
        print(
            f"\n[{target_name}] train={t_data['train_rows']:,}, test={t_data['test_rows']:,}"
        )
        for model_name, m in t_data["models"].items():
            note = m.get("baseline_note", "")
            print(
                f"  - {model_name:20s}: MAE={m['mae']:.2f}, RMSE={m['rmse']:.2f}, "
                f"R2={m['r2']:.4f} {note}"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
