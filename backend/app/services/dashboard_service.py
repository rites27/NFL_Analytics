"""Database queries for the NFL Dashboard endpoint."""

from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.models.nfl import Game, Player, PlayerWeeklyStat, Team, TeamWeeklyStat
from app.schemas.dashboard import (
    DashboardLeaderItem,
    DashboardOverviewResponse,
    DashboardScoringTrendItem,
    DashboardSuperBowlSummary,
)


def _detect_latest_available_season(db: Session) -> int:
    """Return the latest season that has both completed games and player stats."""
    game_seasons = set(
        db.scalars(
            select(func.distinct(Game.season)).where(
                Game.home_score.is_not(None),
                Game.away_score.is_not(None),
            )
        ).all()
    )
    stat_seasons = set(
        db.scalars(select(func.distinct(PlayerWeeklyStat.season))).all()
    )
    common = game_seasons & stat_seasons
    if not common:
        raise HTTPException(
            status_code=404,
            detail="No completed season data available in the database.",
        )
    return max(common)


def _get_top_leader_for_season(
    db: Session,
    season: int,
    season_type: str,
    stat_column: str,
) -> DashboardLeaderItem | None:
    """Fetch the single top player for a given stat column in a season."""
    col_attr = getattr(PlayerWeeklyStat, stat_column)
    stat_sum = func.coalesce(func.sum(col_attr), 0).label("stat_value")
    games_cnt = func.count(func.distinct(PlayerWeeklyStat.game_id)).label("games_with_stats")

    stmt = (
        select(
            PlayerWeeklyStat.player_id,
            Player.display_name,
            Player.position,
            func.max(PlayerWeeklyStat.team).label("team"),
            Player.headshot,
            games_cnt,
            stat_sum,
        )
        .join(Player, PlayerWeeklyStat.player_id == Player.gsis_id)
        .where(
            PlayerWeeklyStat.season == season,
            PlayerWeeklyStat.player_id.is_not(None),
        )
    )
    if season_type != "ALL":
        stmt = stmt.where(PlayerWeeklyStat.season_type == season_type)

    stmt = (
        stmt.group_by(
            PlayerWeeklyStat.player_id,
            Player.display_name,
            Player.position,
            Player.headshot,
        )
        .having(stat_sum > 0)
        .order_by(desc("stat_value"))
        .limit(1)
    )
    row = db.execute(stmt).first()
    if not row:
        return None
    return DashboardLeaderItem(
        player_id=row.player_id,
        display_name=row.display_name,
        position=row.position,
        team=row.team,
        headshot=row.headshot,
        games_with_stats=int(row.games_with_stats),
        stat_value=float(row.stat_value),
    )


def get_dashboard_overview(
    db: Session,
    season: int | None,
    season_type: str,
) -> DashboardOverviewResponse:
    """Build dashboard KPIs, season leaders, latest Super Bowl, and scoring trend."""
    target_season = season if season is not None else _detect_latest_available_season(db)

    if season_type == "REG":
        game_types = ["REG"]
    elif season_type == "POST":
        game_types = ["WC", "DIV", "CON", "SB"]
    else:
        game_types = ["REG", "WC", "DIV", "CON", "SB"]
    total_games = int(
        db.scalar(
            select(func.count(Game.game_id)).where(
                Game.season == target_season,
                Game.game_type.in_(game_types),
            )
        )
        or 0
    )
    if total_games == 0:
        raise HTTPException(
            status_code=404,
            detail=f"No {season_type} games found for season {target_season}.",
        )

    total_players = int(db.scalar(select(func.count(Player.gsis_id))) or 0)
    active_teams = int(
        db.scalar(
            select(func.count(func.distinct(TeamWeeklyStat.team))).where(
                TeamWeeklyStat.season == target_season
            )
        )
        or 0
    )

    # Latest completed Super Bowl up to and including target_season.
    sb_game = db.scalar(
        select(Game)
        .where(
            Game.game_type == "SB",
            Game.season <= target_season,
            Game.home_score.is_not(None),
            Game.away_score.is_not(None),
        )
        .order_by(Game.season.desc())
        .limit(1)
    )
    latest_sb: DashboardSuperBowlSummary | None = None
    if sb_game and sb_game.home_score is not None and sb_game.away_score is not None:
        teams_map = {
            t.team_abbr: t
            for t in db.scalars(
                select(Team).where(Team.team_abbr.in_([sb_game.home_team, sb_game.away_team]))
            ).all()
        }
        home_won = sb_game.home_score >= sb_game.away_score
        winner_abbr = sb_game.home_team if home_won else sb_game.away_team
        loser_abbr = sb_game.away_team if home_won else sb_game.home_team
        winner_team = teams_map.get(winner_abbr)
        loser_team = teams_map.get(loser_abbr)
        latest_sb = DashboardSuperBowlSummary(
            season=sb_game.season,
            game_id=sb_game.game_id,
            gameday=sb_game.gameday,
            winner_team=winner_abbr,
            winner_name=winner_team.team_name if winner_team else winner_abbr,
            winner_logo=winner_team.team_logo_espn if winner_team else None,
            winner_score=sb_game.home_score if home_won else sb_game.away_score,
            loser_team=loser_abbr,
            loser_name=loser_team.team_name if loser_team else loser_abbr,
            loser_score=sb_game.away_score if home_won else sb_game.home_score,
            stadium=sb_game.stadium,
        )

    # Scoring trend across all seeded seasons (regular season average total points).
    trend_rows = db.execute(
        select(
            Game.season,
            func.count(Game.game_id).label("games_played"),
            func.avg(Game.total).label("avg_total"),
        )
        .where(
            Game.game_type == "REG",
            Game.total.is_not(None),
        )
        .group_by(Game.season)
        .order_by(Game.season.asc())
    ).all()

    scoring_trend = [
        DashboardScoringTrendItem(
            season=int(r.season),
            games_played=int(r.games_played),
            avg_total_points=round(float(r.avg_total), 2),
        )
        for r in trend_rows
        if r.avg_total is not None
    ]

    return DashboardOverviewResponse(
        season=target_season,
        season_type=season_type,
        total_games_in_season=total_games,
        total_players_in_db=total_players,
        active_teams_count=active_teams,
        latest_super_bowl=latest_sb,
        passing_leader=_get_top_leader_for_season(db, target_season, season_type, "passing_yards"),
        rushing_leader=_get_top_leader_for_season(db, target_season, season_type, "rushing_yards"),
        receiving_leader=_get_top_leader_for_season(
            db, target_season, season_type, "receiving_yards"
        ),
        scoring_trend=scoring_trend,
    )
