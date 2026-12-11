"""Sync script: train production Linear Regression models (2015-2026) and store upcoming predictions.

Reads from the seeded database (SQLite or Neon PostgreSQL) without
downloading data or altering historical evaluation artifacts.
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import pandas as pd

from app.database import create_db_engine
from app.ml.upcoming import generate_upcoming_predictions, save_upcoming_predictions
from scripts.run_ml_analysis import load_dataframes_from_db


def load_current_rosters_from_db(engine) -> pd.DataFrame:
    """Load current_rosters snapshot table from database."""
    query = """
        SELECT gsis_id, season, week, team, position, status,
               status_description_abbr, full_name, jersey_number, headshot_url
        FROM current_rosters
    """
    with engine.connect() as conn:
        return pd.read_sql(query, conn)


def main(argv: list[str] | None = None) -> int:
    """CLI entry point to train 2015-2026 production models and store upcoming predictions."""
    parser = argparse.ArgumentParser(
        description="Generate and store upcoming match yardage predictions."
    )
    parser.add_argument(
        "--reference-date",
        type=str,
        default=None,
        help="Optional YYYY-MM-DD reference date for upcoming game selection.",
    )
    args = parser.parse_args(argv)

    engine = create_db_engine()
    pws_df, tws_df, games_df = load_dataframes_from_db(engine)
    current_rosters_df = load_current_rosters_from_db(engine)

    result = generate_upcoming_predictions(
        pws_df=pws_df,
        tws_df=tws_df,
        games_df=games_df,
        current_rosters_df=current_rosters_df,
        reference_date=args.reference_date,
    )
    saved = save_upcoming_predictions(engine=engine, rows=result["rows"])

    print(
        f"Upcoming predictions synced ({engine.dialect.name}) for "
        f"season={result['season']} week={result['week']} (total={saved} rows):"
    )
    for t_name, train_n in result["train_counts"].items():
        pred_n = result["prediction_counts"].get(t_name, 0)
        print(f"  - {t_name:16s}: train_rows={train_n:,}, upcoming_predictions={pred_n:,}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
