"""Database queries for Teams Explorer and Team Season Analytics."""

from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.nfl import Game, PlayerSeasonRoster, Team, TeamWeeklyStat
from app.schemas.common import TeamBadge
from app.schemas.teams import (
    TeamDefenseSummary,
    TeamGameResult,
    TeamListResponse,
    TeamOffenseSummary,
    TeamRecord,
    TeamRosterMember,
    TeamSeasonAnalyticsResponse,
)


def _to_team_badge(team: Team) -> TeamBadge:
    """Convert a Team ORM model to a TeamBadge schema."""
    return TeamBadge(
        team_abbr=team.team_abbr,
        team_name=team.team_name,
        team_nick=team.team_nick,
        team_conf=team.team_conf,
        team_division=team.team_division,
        team_color=team.team_color,
        team_color2=team.team_color2,
        team_logo_espn=team.team_logo_espn,
        team_wordmark=team.team_wordmark,
    )


def list_teams(
    db: Session,
    conference: str | None,
    division: str | None,
    active_only: bool,
) -> TeamListResponse:
    """Return NFL teams filtered by conference, division, and active status."""
    stmt = select(Team)

    if active_only:
        latest_season = db.scalar(select(func.max(TeamWeeklyStat.season)))
        if latest_season is not None:
            active_abbrs = select(func.distinct(TeamWeeklyStat.team)).where(
                TeamWeeklyStat.season == latest_season
            )
            stmt = stmt.where(Team.team_abbr.in_(active_abbrs))

    if conference:
        stmt = stmt.where(Team.team_conf == conference.strip().upper())
    if division:
        stmt = stmt.where(Team.team_division.ilike(f"%{division.strip()}%"))

    teams = db.scalars(stmt.order_by(Team.team_conf.asc(), Team.team_division.asc(), Team.team_name.asc())).all()
    items = [_to_team_badge(t) for t in teams]
    return TeamListResponse(items=items, total=len(items))


def get_team_season_analytics(
    db: Session,
    team_abbr: str,
    season: int,
    season_type: str,
) -> TeamSeasonAnalyticsResponse:
    """Return team record (with ties), offense, defense, schedule, and roster for a season."""
    code = team_abbr.strip().upper()
    team = db.scalar(select(Team).where(Team.team_abbr == code))
    if not team:
        raise HTTPException(status_code=404, detail=f"Team '{code}' not found.")

    game_stmt = select(Game).where(
        Game.season == season,
        or_(Game.home_team == code, Game.away_team == code),
    )
    if season_type == "REG":
        game_stmt = game_stmt.where(Game.game_type == "REG")
    elif season_type == "POST":
        game_stmt = game_stmt.where(Game.game_type.in_(["WC", "DIV", "CON", "SB"]))

    games = db.scalars(game_stmt.order_by(Game.week.asc(), Game.gameday.asc())).all()
    if not games:
        raise HTTPException(
            status_code=404,
            detail=f"No {season_type} games found for team '{code}' in season {season}.",
        )

    wins = losses = ties = 0
    home_wins = home_losses = home_ties = 0
    away_wins = away_losses = away_ties = 0
    points_for = points_against = 0
    game_results: list[TeamGameResult] = []

    for g in games:
        is_home = g.home_team == code
        opponent = g.away_team if is_home else g.home_team
        team_score = g.home_score if is_home else g.away_score
        opp_score = g.away_score if is_home else g.home_score

        result_label: str | None = None
        if team_score is not None and opp_score is not None:
            points_for += team_score
            points_against += opp_score
            if team_score > opp_score:
                wins += 1
                result_label = "W"
                if is_home:
                    home_wins += 1
                else:
                    away_wins += 1
            elif team_score < opp_score:
                losses += 1
                result_label = "L"
                if is_home:
                    home_losses += 1
                else:
                    away_losses += 1
            else:
                ties += 1
                result_label = "T"
                if is_home:
                    home_ties += 1
                else:
                    away_ties += 1

        game_results.append(
            TeamGameResult(
                game_id=g.game_id,
                week=g.week,
                game_type=g.game_type,
                gameday=g.gameday,
                opponent_team=opponent,
                is_home=is_home,
                team_score=team_score,
                opponent_score=opp_score,
                result_label=result_label,
            )
        )

    completed_games = wins + losses + ties
    win_pct = round((wins + 0.5 * ties) / completed_games, 3) if completed_games > 0 else 0.0

    record = TeamRecord(
        games_played=completed_games,
        wins=wins,
        losses=losses,
        ties=ties,
        win_pct=win_pct,
        home_wins=home_wins,
        home_losses=home_losses,
        home_ties=home_ties,
        away_wins=away_wins,
        away_losses=away_losses,
        away_ties=away_ties,
        points_for=points_for,
        points_against=points_against,
        point_diff=points_for - points_against,
    )

    tws_stmt = select(
        func.coalesce(func.sum(TeamWeeklyStat.completions), 0).label("completions"),
        func.coalesce(func.sum(TeamWeeklyStat.attempts), 0).label("attempts"),
        func.coalesce(func.sum(TeamWeeklyStat.passing_yards), 0).label("passing_yards"),
        func.coalesce(func.sum(TeamWeeklyStat.passing_tds), 0).label("passing_tds"),
        func.coalesce(func.sum(TeamWeeklyStat.passing_interceptions), 0).label(
            "passing_interceptions"
        ),
        func.coalesce(func.sum(TeamWeeklyStat.sacks_suffered), 0).label("sacks_suffered"),
        func.coalesce(func.sum(TeamWeeklyStat.carries), 0).label("carries"),
        func.coalesce(func.sum(TeamWeeklyStat.rushing_yards), 0).label("rushing_yards"),
        func.coalesce(func.sum(TeamWeeklyStat.rushing_tds), 0).label("rushing_tds"),
        func.coalesce(func.sum(TeamWeeklyStat.receptions), 0).label("receptions"),
        func.coalesce(func.sum(TeamWeeklyStat.receiving_yards), 0).label("receiving_yards"),
        func.coalesce(func.sum(TeamWeeklyStat.receiving_tds), 0).label("receiving_tds"),
        func.coalesce(func.sum(TeamWeeklyStat.def_tackles_solo), 0).label("def_tackles_solo"),
        func.coalesce(func.sum(TeamWeeklyStat.def_sacks), 0.0).label("def_sacks"),
        func.coalesce(func.sum(TeamWeeklyStat.def_interceptions), 0).label("def_interceptions"),
        func.coalesce(func.sum(TeamWeeklyStat.def_tds), 0).label("def_tds"),
        func.coalesce(func.sum(TeamWeeklyStat.penalties), 0).label("penalties"),
        func.coalesce(func.sum(TeamWeeklyStat.penalty_yards), 0).label("penalty_yards"),
        func.coalesce(func.sum(TeamWeeklyStat.fumbles_lost_total), 0).label("fumbles_lost_total"),
        func.coalesce(func.sum(TeamWeeklyStat.fg_made), 0).label("fg_made"),
        func.coalesce(func.sum(TeamWeeklyStat.fg_att), 0).label("fg_att"),
        func.coalesce(func.sum(TeamWeeklyStat.pat_made), 0).label("pat_made"),
        func.coalesce(func.sum(TeamWeeklyStat.pat_att), 0).label("pat_att"),
    ).where(
        TeamWeeklyStat.team == code,
        TeamWeeklyStat.season == season,
    )
    if season_type != "ALL":
        tws_stmt = tws_stmt.where(TeamWeeklyStat.season_type == season_type)

    agg = db.execute(tws_stmt).one()

    offense = TeamOffenseSummary(
        completions=int(agg.completions),
        attempts=int(agg.attempts),
        passing_yards=int(agg.passing_yards),
        passing_tds=int(agg.passing_tds),
        passing_interceptions=int(agg.passing_interceptions),
        sacks_suffered=int(agg.sacks_suffered),
        carries=int(agg.carries),
        rushing_yards=int(agg.rushing_yards),
        rushing_tds=int(agg.rushing_tds),
        receptions=int(agg.receptions),
        receiving_yards=int(agg.receiving_yards),
        receiving_tds=int(agg.receiving_tds),
    )

    defense_and_discipline = TeamDefenseSummary(
        def_tackles_solo=int(agg.def_tackles_solo),
        def_sacks=round(float(agg.def_sacks), 2),
        def_interceptions=int(agg.def_interceptions),
        def_tds=int(agg.def_tds),
        penalties=int(agg.penalties),
        penalty_yards=int(agg.penalty_yards),
        fumbles_lost_total=int(agg.fumbles_lost_total),
        fg_made=int(agg.fg_made),
        fg_att=int(agg.fg_att),
        pat_made=int(agg.pat_made),
        pat_att=int(agg.pat_att),
    )

    roster_rows = db.scalars(
        select(PlayerSeasonRoster)
        .where(
            PlayerSeasonRoster.season == season,
            PlayerSeasonRoster.team == code,
        )
        .order_by(PlayerSeasonRoster.position.asc(), PlayerSeasonRoster.full_name.asc())
    ).all()

    roster = [
        TeamRosterMember(
            gsis_id=r.gsis_id,
            full_name=r.full_name,
            position=r.position,
            jersey_number=r.jersey_number,
            status=r.status,
            years_exp=r.years_exp,
        )
        for r in roster_rows
    ]

    return TeamSeasonAnalyticsResponse(
        team=_to_team_badge(team),
        season=season,
        season_type=season_type,
        record=record,
        offense=offense,
        defense_and_discipline=defense_and_discipline,
        games=game_results,
        roster=roster,
    )
