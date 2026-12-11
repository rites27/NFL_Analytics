"""Database queries for NFL Seasons, Standings, and Super Bowl Champions."""

from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.nfl import Game, Team
from app.schemas.seasons import (
    PlayoffGameItem,
    SeasonOverviewItem,
    SeasonsListResponse,
    SeasonStandingsResponse,
    SuperBowlBrief,
    SuperBowlDetailItem,
    SuperBowlsResponse,
    TeamStandingItem,
)


def _teams_lookup(db: Session) -> dict[str, Team]:
    """Return all teams keyed by team_abbr."""
    return {t.team_abbr: t for t in db.scalars(select(Team)).all()}


def _resolve_sb_winner_loser(game: Game) -> tuple[str, int, str | None, str, str, int, str | None, str]:
    """Return (winner_abbr, winner_score, winner_qb, winner_coach, loser_abbr, ...)."""
    home_score = game.home_score or 0
    away_score = game.away_score or 0
    if home_score >= away_score:
        return (
            game.home_team,
            home_score,
            game.home_qb_name,
            game.home_coach,
            game.away_team,
            away_score,
            game.away_qb_name,
            game.away_coach,
        )
    return (
        game.away_team,
        away_score,
        game.away_qb_name,
        game.away_coach,
        game.home_team,
        home_score,
        game.home_qb_name,
        game.home_coach,
    )


def list_seasons(db: Session) -> SeasonsListResponse:
    """Return overview of all seeded seasons (2015-2025) with Super Bowl winners."""
    games = db.scalars(select(Game).order_by(Game.season.desc(), Game.week.asc())).all()
    teams_map = _teams_lookup(db)

    by_season: dict[int, list[Game]] = {}
    for g in games:
        by_season.setdefault(g.season, []).append(g)

    items: list[SeasonOverviewItem] = []
    for season in sorted(by_season.keys(), reverse=True):
        s_games = by_season[season]
        reg_games = [g for g in s_games if g.game_type == "REG"]
        post_games = [g for g in s_games if g.game_type != "REG"]
        totals = [g.total for g in reg_games if g.total is not None]
        avg_total = round(sum(totals) / len(totals), 2) if totals else None

        sb_game = next(
            (
                g
                for g in s_games
                if g.game_type == "SB" and g.home_score is not None and g.away_score is not None
            ),
            None,
        )
        sb_brief: SuperBowlBrief | None = None
        if sb_game:
            w_abbr, w_score, _w_qb, _w_c, l_abbr, l_score, _l_qb, _l_c = _resolve_sb_winner_loser(
                sb_game
            )
            w_team = teams_map.get(w_abbr)
            l_team = teams_map.get(l_abbr)
            sb_brief = SuperBowlBrief(
                game_id=sb_game.game_id,
                gameday=sb_game.gameday,
                winner_team=w_abbr,
                winner_name=w_team.team_name if w_team else w_abbr,
                winner_score=w_score,
                loser_team=l_abbr,
                loser_name=l_team.team_name if l_team else l_abbr,
                loser_score=l_score,
                stadium=sb_game.stadium,
            )

        items.append(
            SeasonOverviewItem(
                season=season,
                total_games=len(s_games),
                reg_games=len(reg_games),
                post_games=len(post_games),
                avg_total_points=avg_total,
                super_bowl=sb_brief,
            )
        )

    return SeasonsListResponse(items=items)


def get_season_standings(db: Session, season: int) -> SeasonStandingsResponse:
    """Compute regular-season standings (with ties) and list playoff games."""
    games = db.scalars(
        select(Game)
        .where(Game.season == season)
        .order_by(Game.week.asc(), Game.gameday.asc())
    ).all()
    if not games:
        raise HTTPException(status_code=404, detail=f"No games found for season {season}.")

    teams_map = _teams_lookup(db)
    records: dict[str, dict[str, int]] = {}
    playoff_games: list[PlayoffGameItem] = []

    for g in games:
        if g.game_type == "REG":
            for abbr in (g.home_team, g.away_team):
                records.setdefault(
                    abbr,
                    {"wins": 0, "losses": 0, "ties": 0, "pf": 0, "pa": 0},
                )
            if g.home_score is None or g.away_score is None:
                continue
            records[g.home_team]["pf"] += g.home_score
            records[g.home_team]["pa"] += g.away_score
            records[g.away_team]["pf"] += g.away_score
            records[g.away_team]["pa"] += g.home_score

            if g.home_score > g.away_score:
                records[g.home_team]["wins"] += 1
                records[g.away_team]["losses"] += 1
            elif g.home_score < g.away_score:
                records[g.away_team]["wins"] += 1
                records[g.home_team]["losses"] += 1
            else:
                records[g.home_team]["ties"] += 1
                records[g.away_team]["ties"] += 1
        else:
            winner: str | None = None
            if g.home_score is not None and g.away_score is not None:
                winner = g.home_team if g.home_score >= g.away_score else g.away_team
            playoff_games.append(
                PlayoffGameItem(
                    game_id=g.game_id,
                    game_type=g.game_type,
                    week=g.week,
                    gameday=g.gameday,
                    away_team=g.away_team,
                    home_team=g.home_team,
                    away_score=g.away_score,
                    home_score=g.home_score,
                    winner_team=winner,
                    stadium=g.stadium,
                )
            )

    standings: list[TeamStandingItem] = []
    for abbr, rec in records.items():
        gp = rec["wins"] + rec["losses"] + rec["ties"]
        win_pct = round((rec["wins"] + 0.5 * rec["ties"]) / gp, 3) if gp > 0 else 0.0
        t = teams_map.get(abbr)
        standings.append(
            TeamStandingItem(
                team_abbr=abbr,
                team_name=t.team_name if t else abbr,
                team_conf=t.team_conf if t else "",
                team_division=t.team_division if t else "",
                team_logo_espn=t.team_logo_espn if t else "",
                games_played=gp,
                wins=rec["wins"],
                losses=rec["losses"],
                ties=rec["ties"],
                win_pct=win_pct,
                points_for=rec["pf"],
                points_against=rec["pa"],
                point_diff=rec["pf"] - rec["pa"],
            )
        )

    standings.sort(
        key=lambda item: (item.team_conf, item.team_division, -item.win_pct, -item.point_diff)
    )

    return SeasonStandingsResponse(
        season=season,
        standings=standings,
        playoff_games=playoff_games,
    )


def list_super_bowls(db: Session) -> SuperBowlsResponse:
    """Return Super Bowl champions history (2015-2025) from games table."""
    sb_games = db.scalars(
        select(Game)
        .where(
            Game.game_type == "SB",
            Game.home_score.is_not(None),
            Game.away_score.is_not(None),
        )
        .order_by(Game.season.desc())
    ).all()
    teams_map = _teams_lookup(db)

    items: list[SuperBowlDetailItem] = []
    for g in sb_games:
        w_abbr, w_score, w_qb, w_coach, l_abbr, l_score, l_qb, l_coach = _resolve_sb_winner_loser(
            g
        )
        w_team = teams_map.get(w_abbr)
        l_team = teams_map.get(l_abbr)
        items.append(
            SuperBowlDetailItem(
                season=g.season,
                game_id=g.game_id,
                gameday=g.gameday,
                stadium=g.stadium,
                winner_team=w_abbr,
                winner_name=w_team.team_name if w_team else w_abbr,
                winner_logo=w_team.team_logo_espn if w_team else None,
                winner_score=w_score,
                winner_qb=w_qb,
                winner_coach=w_coach,
                loser_team=l_abbr,
                loser_name=l_team.team_name if l_team else l_abbr,
                loser_logo=l_team.team_logo_espn if l_team else None,
                loser_score=l_score,
                loser_qb=l_qb,
                loser_coach=l_coach,
                point_margin=w_score - l_score,
            )
        )

    return SuperBowlsResponse(items=items)
