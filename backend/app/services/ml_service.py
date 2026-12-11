"""Service layer for serving precomputed historical analysis and ML artifacts."""

from __future__ import annotations

from functools import lru_cache
import json
from pathlib import Path
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.ml.constants import UPCOMING_DISCLAIMER
from app.models.nfl import MLUpcomingPrediction
from app.schemas.common import compute_total_pages

ARTIFACTS_DIR = Path(__file__).resolve().parent.parent / "ml" / "artifacts"


@lru_cache(maxsize=16)
def _read_cached_json(path_str: str, _mtime_ns: int) -> dict[str, Any]:
    """Read and parse a JSON artifact once per file path and modification timestamp."""
    return json.loads(Path(path_str).read_text(encoding="utf-8"))


def _load_artifact(filename: str, artifacts_dir: Path | None = None) -> dict[str, Any]:
    """Load a precomputed JSON artifact or raise 404 if not yet generated."""
    base_dir = artifacts_dir or ARTIFACTS_DIR
    path = base_dir / filename
    if not path.exists():
        raise HTTPException(
            status_code=404,
            detail=f"Analytics artifact '{filename}' not found. Run scripts/run_ml_analysis.py first.",
        )
    return _read_cached_json(str(path), path.stat().st_mtime_ns)


def get_historical_analysis(artifacts_dir: Path | None = None) -> dict[str, Any]:
    """Return historical statistical analysis summary."""
    return _load_artifact("analysis_summary.json", artifacts_dir)


def get_ml_overview(artifacts_dir: Path | None = None) -> dict[str, Any]:
    """Return ML model evaluation summary without bulky sample prediction arrays."""
    raw = _load_artifact("ml_results.json", artifacts_dir)
    compact_targets: dict[str, Any] = {}
    for target_name, data in raw.get("targets", {}).items():
        compact_targets[target_name] = {
            k: v for k, v in data.items() if k != "sample_predictions"
        }
    return {
        "generated_at": raw.get("generated_at"),
        "split_strategy": raw.get("split_strategy"),
        "limitations": raw.get("limitations", []),
        "targets": compact_targets,
    }


def get_ml_predictions(
    target: str,
    season: int | None = None,
    limit: int = 100,
    artifacts_dir: Path | None = None,
) -> dict[str, Any]:
    """Return filterable holdout sample predictions for a target."""
    raw = _load_artifact("ml_results.json", artifacts_dir)
    target_data = raw.get("targets", {}).get(target)
    if not target_data:
        raise HTTPException(status_code=404, detail=f"Target '{target}' not found.")

    items = target_data.get("sample_predictions", [])
    if season is not None:
        items = [item for item in items if item.get("season") == season]

    sliced = items[:limit]
    return {
        "target": target,
        "population_description": target_data.get("population_description", ""),
        "limitations": raw.get("limitations", []),
        "total": len(items),
        "items": sliced,
    }


def get_upcoming_predictions(
    db: Session,
    target: str | None = None,
    position_group: str | None = None,
    team: str | None = None,
    search: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> dict[str, Any]:
    """Query precomputed upcoming match predictions from ml_upcoming_predictions."""
    stmt = select(MLUpcomingPrediction)
    if target:
        stmt = stmt.where(MLUpcomingPrediction.target == target)
    if position_group:
        stmt = stmt.where(
            MLUpcomingPrediction.position_group == position_group.strip().upper()
        )
    if team:
        stmt = stmt.where(MLUpcomingPrediction.team == team.strip().upper())
    if search:
        stmt = stmt.where(MLUpcomingPrediction.player_name.ilike(f"%{search.strip()}%"))

    total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
    offset = (page - 1) * page_size
    rows = db.scalars(
        stmt.order_by(
            MLUpcomingPrediction.predicted_yards.desc(),
            MLUpcomingPrediction.player_name.asc(),
        )
        .offset(offset)
        .limit(page_size)
    ).all()

    meta_row = db.execute(
        select(
            func.max(MLUpcomingPrediction.season).label("season"),
            func.max(MLUpcomingPrediction.week).label("week"),
            func.max(MLUpcomingPrediction.updated_at).label("updated_at"),
        )
    ).first()

    season_val = int(meta_row.season) if meta_row and meta_row.season is not None else None
    week_val = int(meta_row.week) if meta_row and meta_row.week is not None else None
    updated_val = (
        meta_row.updated_at.isoformat()
        if meta_row and meta_row.updated_at is not None
        else None
    )

    items = [
        {
            "player_id": r.player_id,
            "player_name": r.player_name,
            "position_group": r.position_group,
            "team": r.team,
            "opponent_team": r.opponent_team,
            "season": r.season,
            "week": r.week,
            "gameday": r.gameday.isoformat(),
            "is_home": bool(r.is_home),
            "is_indoor": bool(r.is_indoor),
            "target": r.target,
            "model_name": r.model_name,
            "recent_3_avg": r.recent_3_avg,
            "recent_5_avg": r.recent_5_avg,
            "opp_5_allowed_avg": r.opp_5_allowed_avg,
            "predicted_yards": r.predicted_yards,
            "range_low": r.range_low,
            "range_high": r.range_high,
        }
        for r in rows
    ]

    return {
        "season": season_val,
        "week": week_val,
        "updated_at": updated_val,
        "disclaimer": UPCOMING_DISCLAIMER,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": compute_total_pages(total, page_size),
        "items": items,
    }
