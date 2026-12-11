"""Offline schema and coverage inspector for locally downloaded NFLverse Parquet files.

Reads only local files from backend/data/raw/ using Polars.
Makes zero network requests and never downloads data.
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import Any

import polars as pl

try:
    from scripts.download_nfl_data import (
        DEFAULT_RAW_DIR,
        TARGET_SEASONS,
        DatasetTarget,
        build_targets,
    )
except ImportError:
    from download_nfl_data import (
        DEFAULT_RAW_DIR,
        TARGET_SEASONS,
        DatasetTarget,
        build_targets,
    )


def inspect_local_file(file_path: Path, target: DatasetTarget) -> dict[str, Any]:
    """Read a local Parquet file and return schema, row count, and season coverage."""
    df = pl.read_parquet(file_path)
    seasons_present: list[int] = []
    if "season" in df.columns:
        seasons_present = sorted(
            int(s) for s in df["season"].drop_nulls().unique().to_list()
        )

    columns = [
        {
            "name": col,
            "dtype": str(dtype),
            "nulls": int(df[col].null_count()),
        }
        for col, dtype in df.schema.items()
    ]

    return {
        "key": target.key,
        "dataset": target.dataset,
        "season": target.season,
        "path": str(file_path),
        "bytes": file_path.stat().st_size,
        "rows": df.shape[0],
        "cols": df.shape[1],
        "memory_mb": round(df.estimated_size("mb"), 3),
        "seasons_present": seasons_present,
        "columns": columns,
    }


def format_inspection_report(raw_dir: Path, dataset_filter: str | None = None) -> tuple[str, int, int]:
    """Inspect all matching local Parquet files and return (report_text, found_count, missing_count)."""
    targets = build_targets()
    if dataset_filter:
        targets = [t for t in targets if t.dataset == dataset_filter]

    lines: list[str] = []
    found_count = 0
    missing_count = 0
    seen_dataset_schemas: set[str] = set()

    lines.append("=" * 70)
    lines.append("OFFLINE NFLVERSE PARQUET SCHEMA INSPECTION")
    lines.append(f"Raw directory: {raw_dir}")
    lines.append("=" * 70)

    for target in targets:
        file_path = raw_dir / target.relative_path
        if not file_path.exists():
            missing_count += 1
            lines.append(f"\n[MISSING] {target.key} -> {file_path}")
            continue

        try:
            info = inspect_local_file(file_path, target)
            found_count += 1
        except Exception as exc:
            missing_count += 1
            lines.append(f"\n[UNREADABLE] {target.key} -> {exc}")
            continue

        lines.append(
            f"\n[OK] {info['key']} | {info['bytes']:,} bytes | "
            f"{info['rows']:,} rows x {info['cols']} cols | {info['memory_mb']:.2f} MB"
        )
        if target.season_mode == "all_range":
            missing_seasons = [s for s in TARGET_SEASONS if s not in info["seasons_present"]]
            lines.append(f"     Seasons present: {info['seasons_present']}")
            lines.append(f"     Missing 2015-2025: {missing_seasons}")
        elif target.season_mode == "single":
            lines.append(f"     Seasons present: {info['seasons_present']}")

        # Print full column list once per dataset type to keep output readable.
        if target.dataset not in seen_dataset_schemas:
            seen_dataset_schemas.add(target.dataset)
            lines.append(f"     Schema ({target.dataset}):")
            for col in info["columns"]:
                lines.append(
                    f"       - {col['name']}: {col['dtype']} (nulls: {col['nulls']:,})"
                )

    lines.append("\n" + "=" * 70)
    lines.append(f"Summary: {found_count} local file(s) inspected, {missing_count} missing/unreadable.")
    lines.append("=" * 70)

    return "\n".join(lines), found_count, missing_count


def main(argv: list[str] | None = None) -> int:
    """CLI entry point for offline schema inspection."""
    parser = argparse.ArgumentParser(
        description="Inspect locally downloaded NFLverse Parquet files offline."
    )
    parser.add_argument(
        "--raw-dir",
        type=Path,
        default=DEFAULT_RAW_DIR,
        help="Directory containing downloaded Parquet files.",
    )
    parser.add_argument(
        "--dataset",
        type=str,
        default=None,
        help="Optional dataset filter (e.g., teams, players, schedules).",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Optional path to save the inspection report text.",
    )
    args = parser.parse_args(argv)

    report_text, _found, missing_count = format_inspection_report(
        raw_dir=args.raw_dir,
        dataset_filter=args.dataset,
    )
    print(report_text)

    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(report_text, encoding="utf-8")

    return 0 if missing_count == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
