"""Sequential, resumable NFLverse Parquet downloader for seasons 2015-2025.

Downloads only the 6 required MVP datasets (36 files total):
- teams (combined)
- players (combined)
- schedules (combined, covering 2015-2025)
- weekly_rosters (per-season, 2015-2025)
- weekly_player_stats (per-season, 2015-2025)
- weekly_team_stats (per-season, 2015-2025)

Features:
- Pre-flight HTTP HEAD verification (--verify-only)
- Sequential one-file-at-a-time downloads
- Retry with exponential backoff and jitter
- Safe .part HTTP Range resume (206 Partial Content)
- Parquet validation (size, readability, row count, columns, season rules)
- Persistent JSON manifest so completed files are never downloaded again
- Summary report listing completed, failed, and missing datasets/seasons
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import random
import time
from typing import Any

import polars as pl
import requests

BASE_URL = "https://github.com/nflverse/nflverse-data/releases/download/"
TARGET_SEASONS = list(range(2015, 2026))
LIVE_SEASON = 2026
LIVE_MUTABLE_KEYS = {
    "schedules/all",
    "players/all",
    f"weekly_rosters/{LIVE_SEASON}",
    f"weekly_player_stats/{LIVE_SEASON}",
    f"weekly_team_stats/{LIVE_SEASON}",
}
DEFAULT_RAW_DIR = Path(__file__).resolve().parent.parent / "data" / "raw"
USER_AGENT = "nfl-analytics-downloader/1.0"
CHUNK_SIZE = 32 * 1024


@dataclass(frozen=True)
class DatasetTarget:
    """Represents a single remote Parquet file to download and validate."""

    key: str
    dataset: str
    season: int | None
    url: str
    relative_path: str
    season_mode: str  # "none", "all_range", or "single"


def build_targets(include_2026: bool = False) -> list[DatasetTarget]:
    """Return the exact list of target Parquet files (36 for 2015-2025, 39 with 2026)."""
    seasons = TARGET_SEASONS + ([LIVE_SEASON] if include_2026 else [])
    targets: list[DatasetTarget] = [
        DatasetTarget(
            key="teams/all",
            dataset="teams",
            season=None,
            url=f"{BASE_URL}teams/teams_colors_logos.parquet",
            relative_path="teams/teams_colors_logos.parquet",
            season_mode="none",
        ),
        DatasetTarget(
            key="players/all",
            dataset="players",
            season=None,
            url=f"{BASE_URL}players/players.parquet",
            relative_path="players/players.parquet",
            season_mode="none",
        ),
        DatasetTarget(
            key="schedules/all",
            dataset="schedules",
            season=None,
            url=f"{BASE_URL}schedules/games.parquet",
            relative_path="schedules/games.parquet",
            season_mode="all_range",
        ),
    ]

    for season in seasons:
        targets.append(
            DatasetTarget(
                key=f"weekly_rosters/{season}",
                dataset="weekly_rosters",
                season=season,
                url=f"{BASE_URL}weekly_rosters/roster_weekly_{season}.parquet",
                relative_path=f"weekly_rosters/roster_weekly_{season}.parquet",
                season_mode="single",
            )
        )

    for season in seasons:
        targets.append(
            DatasetTarget(
                key=f"weekly_player_stats/{season}",
                dataset="weekly_player_stats",
                season=season,
                url=f"{BASE_URL}stats_player/stats_player_week_{season}.parquet",
                relative_path=f"weekly_player_stats/stats_player_week_{season}.parquet",
                season_mode="single",
            )
        )

    for season in seasons:
        targets.append(
            DatasetTarget(
                key=f"weekly_team_stats/{season}",
                dataset="weekly_team_stats",
                season=season,
                url=f"{BASE_URL}stats_team/stats_team_week_{season}.parquet",
                relative_path=f"weekly_team_stats/stats_team_week_{season}.parquet",
                season_mode="single",
            )
        )

    return targets


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def compute_sha256(file_path: Path) -> str:
    """Compute SHA-256 hex digest of a file."""
    digest = hashlib.sha256()
    with file_path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_manifest(manifest_path: Path) -> dict[str, Any]:
    """Load download manifest JSON or return a fresh structure."""
    if manifest_path.exists():
        try:
            data = json.loads(manifest_path.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("files"), dict):
                return data
        except (OSError, json.JSONDecodeError):
            pass
    return {"version": 1, "updated_at": utc_now_iso(), "files": {}}


def save_manifest(manifest_path: Path, manifest: dict[str, Any]) -> None:
    """Atomically write download manifest JSON to disk."""
    manifest["updated_at"] = utc_now_iso()
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = manifest_path.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    tmp_path.replace(manifest_path)


def validate_parquet_file(
    file_path: Path,
    target: DatasetTarget,
    expected_bytes: int | None = None,
) -> dict[str, Any]:
    """Validate file size, Parquet readability, rows, columns, and season rules.

    Raises ValueError if any check fails.
    """
    if not file_path.exists():
        raise ValueError(f"File does not exist: {file_path}")

    actual_bytes = file_path.stat().st_size
    if actual_bytes <= 0:
        raise ValueError(f"File is empty: {file_path}")

    if expected_bytes is not None and expected_bytes > 0 and actual_bytes != expected_bytes:
        raise ValueError(
            f"Size mismatch for {target.key}: expected {expected_bytes} bytes, got {actual_bytes}"
        )

    try:
        df = pl.read_parquet(file_path)
    except Exception as exc:
        raise ValueError(f"Unreadable Parquet file for {target.key}: {exc}") from exc

    row_count, col_count = df.shape
    if row_count <= 0:
        raise ValueError(f"Parquet file has 0 rows: {target.key}")
    if col_count <= 0:
        raise ValueError(f"Parquet file has 0 columns: {target.key}")

    seasons_present: list[int] = []
    if target.season_mode == "none":
        # Master tables (teams, players) do not require a season column.
        pass
    elif target.season_mode == "all_range":
        if "season" not in df.columns:
            raise ValueError(f"Missing 'season' column in combined dataset: {target.key}")
        seasons_present = sorted(
            int(s) for s in df["season"].drop_nulls().unique().to_list()
        )
        missing_seasons = [s for s in TARGET_SEASONS if s not in seasons_present]
        if missing_seasons:
            raise ValueError(
                f"Combined dataset {target.key} missing target seasons: {missing_seasons}"
            )
    elif target.season_mode == "single":
        if "season" not in df.columns:
            raise ValueError(f"Missing 'season' column in per-season dataset: {target.key}")
        seasons_present = sorted(
            int(s) for s in df["season"].drop_nulls().unique().to_list()
        )
        if target.season not in seasons_present:
            raise ValueError(
                f"Per-season file {target.key} does not contain expected season {target.season}"
            )
    else:
        raise ValueError(f"Unknown season_mode: {target.season_mode}")

    return {
        "actual_bytes": actual_bytes,
        "row_count": row_count,
        "column_count": col_count,
        "columns": list(df.columns),
        "seasons_present": seasons_present,
    }


def should_skip_target(
    target: DatasetTarget,
    file_path: Path,
    manifest: dict[str, Any],
) -> bool:
    """Return True if manifest marks target completed and local file is still valid."""
    entry = manifest.get("files", {}).get(target.key)
    if not entry or entry.get("status") != "completed":
        return False
    if not file_path.exists():
        return False

    expected_bytes = entry.get("expected_bytes") or entry.get("actual_bytes")
    try:
        validate_parquet_file(file_path, target, expected_bytes=expected_bytes)
        return True
    except ValueError:
        return False


def probe_target(
    session: requests.Session,
    target: DatasetTarget,
    timeout: int,
) -> dict[str, Any]:
    """Send an HTTP HEAD request to inspect status, Content-Length, and Accept-Ranges."""
    response = session.head(
        target.url,
        allow_redirects=True,
        timeout=timeout,
        headers={"User-Agent": USER_AGENT},
    )
    response.raise_for_status()
    content_length_raw = response.headers.get("Content-Length")
    expected_bytes = (
        int(content_length_raw)
        if content_length_raw and content_length_raw.isdigit()
        else None
    )
    accept_ranges = response.headers.get("Accept-Ranges", "")
    return {
        "status_code": response.status_code,
        "expected_bytes": expected_bytes,
        "resume_supported": accept_ranges.lower() == "bytes",
        "resolved_url": response.url,
    }


def backoff_delay(attempt: int, base_seconds: float = 2.0, cap_seconds: float = 30.0) -> float:
    """Calculate exponential backoff delay with small random jitter."""
    raw = min(cap_seconds, base_seconds * (2 ** (attempt - 1)))
    return raw + random.uniform(0.0, 0.5)


def download_with_resume(
    session: requests.Session,
    target: DatasetTarget,
    dest_path: Path,
    timeout: int,
    max_retries: int,
) -> dict[str, Any]:
    """Download a single file with retry, exponential backoff, and .part Range resume."""
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    part_path = dest_path.with_suffix(".parquet.part")

    last_error: Exception | None = None
    expected_bytes: int | None = None
    resume_supported = True

    for attempt in range(1, max_retries + 1):
        try:
            # Probe metadata if we don't know expected size yet.
            if expected_bytes is None:
                try:
                    meta = probe_target(session, target, timeout=timeout)
                    expected_bytes = meta["expected_bytes"]
                    resume_supported = meta["resume_supported"]
                except requests.RequestException:
                    # Fall back to GET if HEAD is transiently slow; GET still checks size.
                    pass

            existing_bytes = part_path.stat().st_size if part_path.exists() else 0

            # If .part already matches expected_bytes, skip transfer and validate directly.
            if expected_bytes is not None and expected_bytes > 0 and existing_bytes == expected_bytes:
                pass
            else:
                if existing_bytes > 0 and expected_bytes and existing_bytes > expected_bytes:
                    part_path.unlink(missing_ok=True)
                    existing_bytes = 0

                headers = {"User-Agent": USER_AGENT}
                if existing_bytes > 0 and resume_supported:
                    headers["Range"] = f"bytes={existing_bytes}-"

                with session.get(
                    target.url,
                    stream=True,
                    timeout=timeout,
                    headers=headers,
                    allow_redirects=True,
                ) as response:
                    if response.status_code == 416 and expected_bytes and existing_bytes == expected_bytes:
                        # Range already satisfied completely on disk.
                        pass
                    else:
                        response.raise_for_status()

                        if response.status_code == 206 and existing_bytes > 0:
                            mode = "ab"
                        else:
                            # Server returned 200 OK (full body); restart .part cleanly.
                            mode = "wb"
                            existing_bytes = 0

                        if expected_bytes is None:
                            cl_hdr = response.headers.get("Content-Length")
                            if cl_hdr and cl_hdr.isdigit():
                                expected_bytes = int(cl_hdr) + (existing_bytes if mode == "ab" else 0)

                        with part_path.open(mode) as handle:
                            for chunk in response.iter_content(chunk_size=CHUNK_SIZE):
                                if chunk:
                                    handle.write(chunk)

            # Validate the downloaded .part file before promoting it to .parquet.
            stats = validate_parquet_file(part_path, target, expected_bytes=expected_bytes)
            part_path.replace(dest_path)
            stats["expected_bytes"] = expected_bytes or stats["actual_bytes"]
            stats["sha256"] = compute_sha256(dest_path)
            stats["resume_supported"] = resume_supported
            stats["attempts"] = attempt
            return stats

        except ValueError as exc:
            # Corrupt or size-mismatched file: remove invalid .part so retry starts clean.
            last_error = exc
            if "Size mismatch" not in str(exc):
                part_path.unlink(missing_ok=True)
        except (requests.RequestException, OSError) as exc:
            last_error = exc

        if attempt < max_retries:
            delay = backoff_delay(attempt)
            print(
                f"  [RETRY {attempt}/{max_retries}] {target.key} failed ({last_error}). "
                f"Waiting {delay:.1f}s..."
            )
            time.sleep(delay)

    raise RuntimeError(f"Failed after {max_retries} attempts: {last_error}")


def build_report(targets: list[DatasetTarget], manifest: dict[str, Any], raw_dir: Path) -> dict[str, Any]:
    """Generate a structured report of completed, failed, and missing datasets/seasons."""
    files_map = manifest.get("files", {})
    completed: list[dict[str, Any]] = []
    failed: list[dict[str, Any]] = []
    missing: list[dict[str, Any]] = []

    for target in targets:
        dest_path = raw_dir / target.relative_path
        entry = files_map.get(target.key)
        if entry and entry.get("status") == "completed" and dest_path.exists():
            completed.append(
                {
                    "key": target.key,
                    "dataset": target.dataset,
                    "season": target.season,
                    "bytes": entry.get("actual_bytes"),
                    "rows": entry.get("row_count"),
                }
            )
        elif entry and entry.get("status") == "failed":
            failed.append(
                {
                    "key": target.key,
                    "dataset": target.dataset,
                    "season": target.season,
                    "error": entry.get("error", "Unknown error"),
                }
            )
        else:
            missing.append(
                {
                    "key": target.key,
                    "dataset": target.dataset,
                    "season": target.season,
                }
            )

    return {
        "generated_at": utc_now_iso(),
        "total_targets": len(targets),
        "completed_count": len(completed),
        "failed_count": len(failed),
        "missing_count": len(missing),
        "completed": completed,
        "failed": failed,
        "missing": missing,
    }


def main(argv: list[str] | None = None) -> int:
    """CLI entry point for verifying or downloading NFLverse Parquet files."""
    parser = argparse.ArgumentParser(
        description="Download and validate NFLverse 2015-2025 Parquet datasets."
    )
    parser.add_argument(
        "--raw-dir",
        type=Path,
        default=DEFAULT_RAW_DIR,
        help="Local directory for raw Parquet files and manifest.",
    )
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Run HTTP HEAD verification only without downloading file bodies.",
    )
    parser.add_argument(
        "--dataset",
        type=str,
        default=None,
        help="Optional dataset filter (e.g., teams, players, schedules, weekly_rosters).",
    )
    parser.add_argument(
        "--season",
        type=int,
        default=None,
        help="Optional single season filter (2015-2026).",
    )
    parser.add_argument(
        "--include-2026",
        action="store_true",
        help="Include 2026 in-progress season files alongside 2015-2025.",
    )
    parser.add_argument(
        "--refresh-live",
        action="store_true",
        help="Force re-download only for live-mutable targets (2026, schedules, players).",
    )
    parser.add_argument(
        "--max-retries",
        type=int,
        default=5,
        help="Maximum download attempts per file.",
    )
    parser.add_argument(
        "--timeout",
        type=int,
        default=45,
        help="HTTP timeout in seconds per request.",
    )
    args = parser.parse_args(argv)

    include_2026 = args.include_2026 or args.season == LIVE_SEASON
    targets = build_targets(include_2026=include_2026)
    if args.dataset:
        targets = [t for t in targets if t.dataset == args.dataset]
    if args.season is not None:
        targets = [t for t in targets if t.season == args.season]

    if not targets:
        print("No matching dataset targets found.")
        return 1

    raw_dir: Path = args.raw_dir
    raw_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = raw_dir / "download_manifest.json"
    report_path = raw_dir / "download_report.json"

    session = requests.Session()

    if args.verify_only:
        print(f"Verifying {len(targets)} target URL(s) via HTTP HEAD...")
        total_bytes = 0
        failures = 0
        for target in targets:
            try:
                meta = probe_target(session, target, timeout=args.timeout)
                size = meta["expected_bytes"] or 0
                total_bytes += size
                print(
                    f"[OK] {target.key:28s} bytes={size:>9d} "
                    f"resume={meta['resume_supported']}"
                )
            except Exception as exc:
                failures += 1
                print(f"[FAIL] {target.key:26s} error={exc}")
        print(
            f"\nVerified {len(targets) - failures}/{len(targets)} targets. "
            f"Total reported size: {total_bytes / (1024 * 1024):.2f} MB"
        )
        return 0 if failures == 0 else 1

    manifest = load_manifest(manifest_path)

    for index, target in enumerate(targets, start=1):
        dest_path = raw_dir / target.relative_path
        force_refresh = args.refresh_live and target.key in LIVE_MUTABLE_KEYS
        if not force_refresh and should_skip_target(target, dest_path, manifest):
            print(f"[{index}/{len(targets)}] SKIP (already completed): {target.key}")
            continue

        print(f"[{index}/{len(targets)}] Downloading {target.key}...")
        try:
            stats = download_with_resume(
                session=session,
                target=target,
                dest_path=dest_path,
                timeout=args.timeout,
                max_retries=args.max_retries,
            )
            manifest["files"][target.key] = {
                "status": "completed",
                "dataset": target.dataset,
                "season": target.season,
                "url": target.url,
                "relative_path": target.relative_path,
                "downloaded_at": utc_now_iso(),
                **stats,
            }
            save_manifest(manifest_path, manifest)
            print(
                f"  [DONE] {target.key}: {stats['actual_bytes']:,} bytes, "
                f"{stats['row_count']:,} rows, {stats['column_count']} cols"
            )
        except Exception as exc:
            manifest["files"][target.key] = {
                "status": "failed",
                "dataset": target.dataset,
                "season": target.season,
                "url": target.url,
                "relative_path": target.relative_path,
                "updated_at": utc_now_iso(),
                "error": str(exc),
            }
            save_manifest(manifest_path, manifest)
            print(f"  [FAILED] {target.key}: {exc}")

    report = build_report(build_targets(include_2026=include_2026), manifest, raw_dir)
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    print("\n=== Download Summary ===")
    print(f"Completed: {report['completed_count']}/{report['total_targets']}")
    print(f"Failed:    {report['failed_count']}")
    print(f"Missing:   {report['missing_count']}")
    print(f"Manifest:  {manifest_path}")
    print(f"Report:    {report_path}")

    return 0 if report["failed_count"] == 0 and report["missing_count"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
