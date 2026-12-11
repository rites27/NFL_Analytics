"""Database queries for Players Explorer, Profiles, Stats, and Comparison."""

from __future__ import annotations

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.nfl import Game, Player, PlayerSeasonRoster, PlayerWeeklyStat, Team
from app.schemas.common import TeamBadge, compute_total_pages
from app.schemas.players import (
    PlayerCareerResponse,
    PlayerComparisonItem,
    PlayerComparisonResponse,
    PlayerGameStatItem,
    PlayerGamesResponse,
    PlayerListItem,
    PlayerListResponse,
    PlayerProfileResponse,
    PlayerSeasonStatItem,
    PlayerSeasonsResponse,
)
from app.services.stats_helpers import (
    STATS_LIMITATION_NOTE,
    build_per_game_with_stats,
    build_player_totals,
    player_stat_agg_columns,
)


def _get_player_or_404(db: Session, gsis_id: str) -> Player:
    """Return a Player by gsis_id or raise HTTP 404."""
    player = db.scalar(select(Player).where(Player.gsis_id == gsis_id))
    if not player:
        raise HTTPException(status_code=404, detail=f"Player '{gsis_id}' not found.")
    return player


def list_players(
    db: Session,
    search: str | None,
    position: str | None,
    position_group: str | None,
    team: str | None,
    season: int | None,
    page: int,
    page_size: int,
) -> PlayerListResponse:
    """Search, filter, and paginate NFL players."""
    stmt = select(Player)

    if search:
        stmt = stmt.where(Player.display_name.ilike(f"%{search.strip()}%"))
    if position:
        stmt = stmt.where(Player.position == position.strip().upper())
    if position_group:
        stmt = stmt.where(Player.position_group == position_group.strip().upper())

    if season is not None:
        roster_subq = select(PlayerSeasonRoster.gsis_id).where(
            PlayerSeasonRoster.season == season
        )
        if team:
            roster_subq = roster_subq.where(
                PlayerSeasonRoster.team == team.strip().upper()
            )
        stmt = stmt.where(Player.gsis_id.in_(roster_subq))
    elif team:
        stmt = stmt.where(Player.latest_team == team.strip().upper())

    total = int(
        db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    )
    offset = (page - 1) * page_size
    rows = db.scalars(
        stmt.order_by(Player.last_season.desc(), Player.display_name.asc())
        .offset(offset)
        .limit(page_size)
    ).all()

    items = [
        PlayerListItem(
            gsis_id=p.gsis_id,
            display_name=p.display_name,
            position=p.position,
            position_group=p.position_group,
            latest_team=p.latest_team,
            jersey_number=p.jersey_number,
            rookie_season=p.rookie_season,
            last_season=p.last_season,
            status=p.status,
            headshot=p.headshot,
        )
        for p in rows
    ]

    return PlayerListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=compute_total_pages(total, page_size),
    )


def get_player_profile(db: Session, gsis_id: str) -> PlayerProfileResponse:
    """Return full biographical profile and seasons with recorded stats."""
    player = _get_player_or_404(db, gsis_id)
    team = db.scalar(select(Team).where(Team.team_abbr == player.latest_team))
    team_badge = (
        TeamBadge(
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
        if team
        else None
    )

    seasons_with_stats = sorted(
        int(s)
        for s in db.scalars(
            select(func.distinct(PlayerWeeklyStat.season)).where(
                PlayerWeeklyStat.player_id == gsis_id
            )
        ).all()
    )

    return PlayerProfileResponse(
        gsis_id=player.gsis_id,
        display_name=player.display_name,
        first_name=player.first_name,
        last_name=player.last_name,
        position=player.position,
        position_group=player.position_group,
        status=player.status,
        birth_date=player.birth_date,
        height=player.height,
        weight=player.weight,
        college_name=player.college_name,
        jersey_number=player.jersey_number,
        rookie_season=player.rookie_season,
        last_season=player.last_season,
        latest_team=player.latest_team,
        team_info=team_badge,
        years_of_experience=player.years_of_experience,
        headshot=player.headshot,
        draft_year=player.draft_year,
        draft_round=player.draft_round,
        draft_pick=player.draft_pick,
        draft_team=player.draft_team,
        seasons_with_stats=seasons_with_stats,
    )


def get_player_career(
    db: Session,
    gsis_id: str,
    season_type: str,
    include_fantasy: bool,
) -> PlayerCareerResponse:
    """Aggregate 2015-2025 career stats for a single player."""
    player = _get_player_or_404(db, gsis_id)
    stmt = select(*player_stat_agg_columns()).where(PlayerWeeklyStat.player_id == gsis_id)
    if season_type != "ALL":
        stmt = stmt.where(PlayerWeeklyStat.season_type == season_type)

    row = db.execute(stmt).one()
    games_with_stats = int(row.games_with_stats or 0)
    totals = build_player_totals(row, include_fantasy=include_fantasy)
    per_game = build_per_game_with_stats(totals, games_with_stats)

    return PlayerCareerResponse(
        gsis_id=player.gsis_id,
        display_name=player.display_name,
        position=player.position,
        season_type=season_type,
        games_with_stats=games_with_stats,
        totals=totals,
        per_game_with_stats=per_game,
        stats_note=STATS_LIMITATION_NOTE,
    )


def get_player_seasons(
    db: Session,
    gsis_id: str,
    season_type: str,
    include_fantasy: bool,
) -> PlayerSeasonsResponse:
    """Return season-by-season statistical breakdown for a player."""
    player = _get_player_or_404(db, gsis_id)
    stmt = select(
        PlayerWeeklyStat.season,
        PlayerWeeklyStat.team,
        *player_stat_agg_columns(),
    ).where(PlayerWeeklyStat.player_id == gsis_id)

    if season_type != "ALL":
        stmt = stmt.where(PlayerWeeklyStat.season_type == season_type)

    stmt = stmt.group_by(PlayerWeeklyStat.season, PlayerWeeklyStat.team).order_by(
        PlayerWeeklyStat.season.asc()
    )
    rows = db.execute(stmt).all()

    items = [
        PlayerSeasonStatItem(
            season=int(r.season),
            team=r.team,
            games_with_stats=int(r.games_with_stats or 0),
            completions=int(r.completions or 0),
            attempts=int(r.attempts or 0),
            passing_yards=int(r.passing_yards or 0),
            passing_tds=int(r.passing_tds or 0),
            passing_interceptions=int(r.passing_interceptions or 0),
            carries=int(r.carries or 0),
            rushing_yards=int(r.rushing_yards or 0),
            rushing_tds=int(r.rushing_tds or 0),
            receptions=int(r.receptions or 0),
            targets=int(r.targets or 0),
            receiving_yards=int(r.receiving_yards or 0),
            receiving_tds=int(r.receiving_tds or 0),
            def_tackles_solo=int(r.def_tackles_solo or 0),
            def_sacks=round(float(r.def_sacks or 0.0), 2),
            def_interceptions=int(r.def_interceptions or 0),
            fg_made=int(r.fg_made or 0),
            fg_att=int(r.fg_att or 0),
            fantasy_points=round(float(r.fantasy_points or 0.0), 2) if include_fantasy else None,
            fantasy_points_ppr=(
                round(float(r.fantasy_points_ppr or 0.0), 2) if include_fantasy else None
            ),
        )
        for r in rows
    ]

    return PlayerSeasonsResponse(
        gsis_id=player.gsis_id,
        display_name=player.display_name,
        season_type=season_type,
        items=items,
    )


def get_player_games(
    db: Session,
    gsis_id: str,
    season: int | None,
    season_type: str,
    include_fantasy: bool,
    page: int,
    page_size: int,
) -> PlayerGamesResponse:
    """Return paginated match-wise game log for a player."""
    player = _get_player_or_404(db, gsis_id)

    base_stmt = (
        select(PlayerWeeklyStat, Game)
        .outerjoin(Game, PlayerWeeklyStat.game_id == Game.game_id)
        .where(PlayerWeeklyStat.player_id == gsis_id)
    )
    if season is not None:
        base_stmt = base_stmt.where(PlayerWeeklyStat.season == season)
    if season_type != "ALL":
        base_stmt = base_stmt.where(PlayerWeeklyStat.season_type == season_type)

    count_stmt = select(func.count(PlayerWeeklyStat.id)).where(
        PlayerWeeklyStat.player_id == gsis_id
    )
    if season is not None:
        count_stmt = count_stmt.where(PlayerWeeklyStat.season == season)
    if season_type != "ALL":
        count_stmt = count_stmt.where(PlayerWeeklyStat.season_type == season_type)

    total = int(db.scalar(count_stmt) or 0)
    offset = (page - 1) * page_size
    rows = db.execute(
        base_stmt.order_by(PlayerWeeklyStat.season.desc(), PlayerWeeklyStat.week.asc())
        .offset(offset)
        .limit(page_size)
    ).all()

    items = [
        PlayerGameStatItem(
            season=stat.season,
            week=stat.week,
            season_type=stat.season_type,
            game_id=stat.game_id,
            gameday=game.gameday if game else None,
            team=stat.team,
            opponent_team=stat.opponent_team,
            home_team=game.home_team if game else None,
            away_team=game.away_team if game else None,
            home_score=game.home_score if game else None,
            away_score=game.away_score if game else None,
            completions=stat.completions,
            attempts=stat.attempts,
            passing_yards=stat.passing_yards,
            passing_tds=stat.passing_tds,
            passing_interceptions=stat.passing_interceptions,
            carries=stat.carries,
            rushing_yards=stat.rushing_yards,
            rushing_tds=stat.rushing_tds,
            receptions=stat.receptions,
            targets=stat.targets,
            receiving_yards=stat.receiving_yards,
            receiving_tds=stat.receiving_tds,
            def_tackles_solo=stat.def_tackles_solo,
            def_sacks=round(stat.def_sacks, 2),
            def_interceptions=stat.def_interceptions,
            fg_made=stat.fg_made,
            fg_att=stat.fg_att,
            fantasy_points=round(stat.fantasy_points, 2) if include_fantasy else None,
            fantasy_points_ppr=round(stat.fantasy_points_ppr, 2) if include_fantasy else None,
        )
        for stat, game in rows
    ]

    return PlayerGamesResponse(
        gsis_id=player.gsis_id,
        display_name=player.display_name,
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=compute_total_pages(total, page_size),
    )


def compare_players(
    db: Session,
    player_ids: list[str],
    season: int | None,
    season_type: str,
    include_fantasy: bool,
) -> PlayerComparisonResponse:
    """Compare 2 to 4 players side by side with totals and per_game_with_stats."""
    cleaned_ids = [pid.strip() for pid in player_ids if pid.strip()]
    if len(cleaned_ids) < 2 or len(cleaned_ids) > 4:
        raise HTTPException(
            status_code=400,
            detail="Provide between 2 and 4 player_ids for comparison.",
        )
    if len(set(cleaned_ids)) != len(cleaned_ids):
        raise HTTPException(
            status_code=400,
            detail="Duplicate player_ids are not allowed in comparison.",
        )

    players_map = {
        p.gsis_id: p
        for p in db.scalars(select(Player).where(Player.gsis_id.in_(cleaned_ids))).all()
    }
    missing = [pid for pid in cleaned_ids if pid not in players_map]
    if missing:
        raise HTTPException(
            status_code=404,
            detail=f"Player(s) not found: {', '.join(missing)}",
        )

    stmt = (
        select(
            PlayerWeeklyStat.player_id,
            func.max(PlayerWeeklyStat.team).label("stat_team"),
            *player_stat_agg_columns(),
        )
        .where(PlayerWeeklyStat.player_id.in_(cleaned_ids))
        .group_by(PlayerWeeklyStat.player_id)
    )
    if season_type != "ALL":
        stmt = stmt.where(PlayerWeeklyStat.season_type == season_type)
    if season is not None:
        stmt = stmt.where(PlayerWeeklyStat.season == season)

    stats_by_id = {row.player_id: row for row in db.execute(stmt).all()}

    items: list[PlayerComparisonItem] = []
    pos_groups: set[str] = set()
    for pid in cleaned_ids:
        player = players_map[pid]
        if player.position_group:
            pos_groups.add(player.position_group)

        row = stats_by_id.get(pid)
        if row is not None:
            games_with_stats = int(row.games_with_stats or 0)
            totals = build_player_totals(row, include_fantasy=include_fantasy)
            per_game = build_per_game_with_stats(totals, games_with_stats)
            team_code = row.stat_team or player.latest_team
        else:
            games_with_stats = 0
            totals = build_player_totals(
                type(
                    "_EmptyRow",
                    (),
                    {
                        col.key: 0
                        for col in player_stat_agg_columns()
                        if hasattr(col, "key")
                    },
                )(),
                include_fantasy=include_fantasy,
            )
            per_game = None
            team_code = player.latest_team

        items.append(
            PlayerComparisonItem(
                gsis_id=player.gsis_id,
                display_name=player.display_name,
                position=player.position,
                position_group=player.position_group,
                team=team_code,
                headshot=player.headshot,
                games_with_stats=games_with_stats,
                has_stats=games_with_stats > 0,
                totals=totals,
                per_game_with_stats=per_game,
            )
        )

    same_pos_group = len(pos_groups) <= 1
    comparison_note = (
        None
        if same_pos_group
        else (
            "Selected players belong to different position groups "
            f"({', '.join(sorted(pos_groups))}). Compare position-relevant metrics carefully."
        )
    )

    return PlayerComparisonResponse(
        season=season,
        season_type=season_type,
        same_position_group=same_pos_group,
        comparison_note=comparison_note,
        limitation_note=STATS_LIMITATION_NOTE,
        players=items,
    )
