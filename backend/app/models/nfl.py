"""Cross-dialect SQLAlchemy ORM models for NFL historical data (2015-2025).

Compatible with both local SQLite and Neon PostgreSQL.
"""

from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Date, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Team(Base):
    """NFL team metadata, branding colors, and logo URLs."""

    __tablename__ = "teams"
    __table_args__ = (Index("ix_teams_conf_div", "team_conf", "team_division"),)

    team_abbr: Mapped[str] = mapped_column(String(10), primary_key=True)
    team_id: Mapped[str] = mapped_column(String(16), nullable=False)
    team_name: Mapped[str] = mapped_column(String(100), nullable=False)
    team_nick: Mapped[str] = mapped_column(String(50), nullable=False)
    team_conf: Mapped[str] = mapped_column(String(10), nullable=False)
    team_division: Mapped[str] = mapped_column(String(30), nullable=False)
    team_color: Mapped[str] = mapped_column(String(16), nullable=False)
    team_color2: Mapped[str] = mapped_column(String(16), nullable=False)
    team_color3: Mapped[str | None] = mapped_column(String(16), nullable=True)
    team_color4: Mapped[str | None] = mapped_column(String(16), nullable=True)
    team_logo_wikipedia: Mapped[str] = mapped_column(Text, nullable=False)
    team_logo_espn: Mapped[str] = mapped_column(Text, nullable=False)
    team_wordmark: Mapped[str] = mapped_column(Text, nullable=False)
    team_conference_logo: Mapped[str] = mapped_column(Text, nullable=False)
    team_league_logo: Mapped[str] = mapped_column(Text, nullable=False)
    team_logo_squared: Mapped[str] = mapped_column(Text, nullable=False)


class Player(Base):
    """Master NFL player biographical and draft reference table."""

    __tablename__ = "players"
    __table_args__ = (
        Index("ix_players_display_name", "display_name"),
        Index("ix_players_position", "position"),
        Index("ix_players_latest_team", "latest_team"),
        Index("ix_players_seasons", "rookie_season", "last_season"),
    )

    gsis_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    first_name: Mapped[str] = mapped_column(String(60), nullable=False)
    last_name: Mapped[str] = mapped_column(String(60), nullable=False)
    position: Mapped[str | None] = mapped_column(String(16), nullable=True)
    position_group: Mapped[str | None] = mapped_column(String(16), nullable=True)
    status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    birth_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    weight: Mapped[int | None] = mapped_column(Integer, nullable=True)
    college_name: Mapped[str] = mapped_column(String(255), nullable=False)
    jersey_number: Mapped[str | None] = mapped_column(String(10), nullable=True)
    rookie_season: Mapped[int] = mapped_column(Integer, nullable=False)
    last_season: Mapped[int] = mapped_column(Integer, nullable=False)
    latest_team: Mapped[str] = mapped_column(String(10), nullable=False)
    years_of_experience: Mapped[int | None] = mapped_column(Integer, nullable=True)
    headshot: Mapped[str | None] = mapped_column(Text, nullable=True)
    draft_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    draft_round: Mapped[int | None] = mapped_column(Integer, nullable=True)
    draft_pick: Mapped[int | None] = mapped_column(Integer, nullable=True)
    draft_team: Mapped[str | None] = mapped_column(String(10), nullable=True)

    weekly_stats: Mapped[list[PlayerWeeklyStat]] = relationship(
        back_populates="player",
        passive_deletes=True,
    )


class Game(Base):
    """NFL game schedules and final scores for seasons 2015-2025."""

    __tablename__ = "games"
    __table_args__ = (
        Index("ix_games_season_week", "season", "week"),
        Index("ix_games_season_type", "season", "game_type"),
        Index("ix_games_teams", "home_team", "away_team"),
    )

    game_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    season: Mapped[int] = mapped_column(Integer, nullable=False)
    game_type: Mapped[str] = mapped_column(String(10), nullable=False)
    week: Mapped[int] = mapped_column(Integer, nullable=False)
    gameday: Mapped[date] = mapped_column(Date, nullable=False)
    weekday: Mapped[str] = mapped_column(String(16), nullable=False)
    gametime: Mapped[str | None] = mapped_column(String(16), nullable=True)
    away_team: Mapped[str] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=False
    )
    home_team: Mapped[str] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=False
    )
    away_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    home_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    location: Mapped[str] = mapped_column(String(16), nullable=False)
    result: Mapped[int | None] = mapped_column(Integer, nullable=True)
    total: Mapped[int | None] = mapped_column(Integer, nullable=True)
    overtime: Mapped[int | None] = mapped_column(Integer, nullable=True)
    div_game: Mapped[int] = mapped_column(Integer, nullable=False)
    roof: Mapped[str] = mapped_column(String(20), nullable=False)
    surface: Mapped[str] = mapped_column(String(30), nullable=False)
    temp: Mapped[int | None] = mapped_column(Integer, nullable=True)
    wind: Mapped[int | None] = mapped_column(Integer, nullable=True)
    away_qb_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    home_qb_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    away_qb_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    home_qb_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    away_coach: Mapped[str] = mapped_column(String(100), nullable=False)
    home_coach: Mapped[str] = mapped_column(String(100), nullable=False)
    stadium_id: Mapped[str] = mapped_column(String(20), nullable=False)
    stadium: Mapped[str] = mapped_column(String(120), nullable=False)

    away_team_rel: Mapped[Team] = relationship(foreign_keys=[away_team])
    home_team_rel: Mapped[Team] = relationship(foreign_keys=[home_team])


class PlayerSeasonRoster(Base):
    """Season-level player roster summary per (season, gsis_id, team).

    Note: gsis_id is indexed without a hard FK because 9 roster player IDs in
    NFLverse weekly_rosters (2015-2025) are absent from players.parquet.
    """

    __tablename__ = "player_season_rosters"
    __table_args__ = (
        UniqueConstraint("season", "gsis_id", "team", name="uq_roster_season_player_team"),
        Index("ix_rosters_season_team", "season", "team"),
        Index("ix_rosters_gsis_id", "gsis_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    season: Mapped[int] = mapped_column(Integer, nullable=False)
    gsis_id: Mapped[str] = mapped_column(String(32), nullable=False)
    team: Mapped[str] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=False
    )
    position: Mapped[str | None] = mapped_column(String(16), nullable=True)
    jersey_number: Mapped[str | None] = mapped_column(String(10), nullable=True)
    status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    full_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    years_exp: Mapped[int | None] = mapped_column(Integer, nullable=True)
    last_week: Mapped[int] = mapped_column(Integer, nullable=False)
    game_type: Mapped[str] = mapped_column(String(10), nullable=False)
    headshot_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    team_rel: Mapped[Team] = relationship()


class PlayerWeeklyStat(Base):
    """Per-game player statistics for seasons 2015-2025."""

    __tablename__ = "player_weekly_stats"
    __table_args__ = (
        Index("ix_pws_season_week", "season", "week"),
        Index("ix_pws_player_season", "player_id", "season"),
        Index("ix_pws_game_id", "game_id"),
        Index("ix_pws_team_season", "team", "season"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    season: Mapped[int] = mapped_column(Integer, nullable=False)
    week: Mapped[int] = mapped_column(Integer, nullable=False)
    season_type: Mapped[str] = mapped_column(String(10), nullable=False)
    game_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("games.game_id"), nullable=False
    )
    player_id: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("players.gsis_id"), nullable=True
    )
    player_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    player_display_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    position: Mapped[str | None] = mapped_column(String(16), nullable=True)
    position_group: Mapped[str | None] = mapped_column(String(16), nullable=True)
    team: Mapped[str] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=False
    )
    opponent_team: Mapped[str | None] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=True
    )

    # Passing
    completions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_tds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_interceptions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sacks_suffered: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sack_yards_lost: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_air_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_yards_after_catch: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_first_downs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_epa: Mapped[float | None] = mapped_column(Float, nullable=True)
    passing_cpoe: Mapped[float | None] = mapped_column(Float, nullable=True)
    passing_2pt_conversions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Rushing
    carries: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rushing_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rushing_tds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rushing_fumbles: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rushing_fumbles_lost: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rushing_first_downs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rushing_epa: Mapped[float | None] = mapped_column(Float, nullable=True)
    rushing_2pt_conversions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Receiving
    receptions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    targets: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_tds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_fumbles: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_fumbles_lost: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_air_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_yards_after_catch: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_first_downs: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_epa: Mapped[float | None] = mapped_column(Float, nullable=True)
    receiving_2pt_conversions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    target_share: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    air_yards_share: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    wopr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    # Defense
    def_tackles_solo: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_tackles_with_assist: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_tackle_assists: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_tackles_for_loss: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_tackles_for_loss_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_fumbles_forced: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_sacks: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    def_sack_yards: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    def_qb_hits: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_interceptions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_interception_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_pass_defended: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_tds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_safeties: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Kicking & Special Teams
    special_teams_tds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fg_made: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fg_att: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fg_missed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fg_blocked: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fg_long: Mapped[int | None] = mapped_column(Integer, nullable=True)
    fg_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    pat_made: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pat_att: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pat_missed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pat_blocked: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pat_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    gwfg_made: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    gwfg_att: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Reference Fantasy Points
    fantasy_points: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    fantasy_points_ppr: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)

    player: Mapped[Player | None] = relationship(back_populates="weekly_stats")
    game: Mapped[Game] = relationship()


class TeamWeeklyStat(Base):
    """Per-game team statistics for seasons 2015-2025."""

    __tablename__ = "team_weekly_stats"
    __table_args__ = (
        UniqueConstraint("game_id", "team", name="uq_tws_game_team"),
        Index("ix_tws_season_team", "season", "team"),
        Index("ix_tws_game_id", "game_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    season: Mapped[int] = mapped_column(Integer, nullable=False)
    week: Mapped[int] = mapped_column(Integer, nullable=False)
    season_type: Mapped[str] = mapped_column(String(10), nullable=False)
    game_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("games.game_id"), nullable=False
    )
    team: Mapped[str] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=False
    )
    opponent_team: Mapped[str | None] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=True
    )

    # Offense
    completions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_tds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_interceptions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sacks_suffered: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    passing_epa: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    carries: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rushing_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rushing_tds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rushing_epa: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    receptions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    targets: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    receiving_tds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    # Defense, Penalties & Kicking
    def_tackles_solo: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_sacks: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    def_interceptions: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    def_tds: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    penalties: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    penalty_yards: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fumbles_total: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fumbles_lost_total: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fg_made: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    fg_att: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pat_made: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    pat_att: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    game: Mapped[Game] = relationship()


class CurrentRoster(Base):
    """Latest-week snapshot of the current season roster (1 row per player)."""

    __tablename__ = "current_rosters"
    __table_args__ = (
        Index("ix_current_rosters_team_status", "team", "status"),
        Index("ix_current_rosters_position", "position"),
    )

    gsis_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    season: Mapped[int] = mapped_column(Integer, nullable=False)
    week: Mapped[int] = mapped_column(Integer, nullable=False)
    team: Mapped[str] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=False
    )
    position: Mapped[str | None] = mapped_column(String(16), nullable=True)
    status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    status_description_abbr: Mapped[str | None] = mapped_column(String(32), nullable=True)
    full_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    jersey_number: Mapped[str | None] = mapped_column(String(10), nullable=True)
    headshot_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    team_rel: Mapped[Team] = relationship()


class MLUpcomingPrediction(Base):
    """Precomputed upcoming-match yardage estimates for active players."""

    __tablename__ = "ml_upcoming_predictions"
    __table_args__ = (
        UniqueConstraint(
            "player_id", "target", "season", "week", name="uq_ml_upcoming_player_target_wk"
        ),
        Index("ix_ml_upcoming_target_wk", "target", "season", "week"),
        Index("ix_ml_upcoming_team", "team"),
        Index("ix_ml_upcoming_player", "player_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    player_id: Mapped[str] = mapped_column(
        String(32), ForeignKey("players.gsis_id"), nullable=False
    )
    player_name: Mapped[str] = mapped_column(String(120), nullable=False)
    position_group: Mapped[str] = mapped_column(String(16), nullable=False)
    team: Mapped[str] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=False
    )
    opponent_team: Mapped[str] = mapped_column(
        String(10), ForeignKey("teams.team_abbr"), nullable=False
    )
    season: Mapped[int] = mapped_column(Integer, nullable=False)
    week: Mapped[int] = mapped_column(Integer, nullable=False)
    gameday: Mapped[date] = mapped_column(Date, nullable=False)
    is_home: Mapped[int] = mapped_column(Integer, nullable=False)
    is_indoor: Mapped[int] = mapped_column(Integer, nullable=False)
    target: Mapped[str] = mapped_column(String(32), nullable=False)
    model_name: Mapped[str] = mapped_column(String(64), nullable=False)
    recent_3_avg: Mapped[float] = mapped_column(Float, nullable=False)
    recent_5_avg: Mapped[float] = mapped_column(Float, nullable=False)
    opp_5_allowed_avg: Mapped[float] = mapped_column(Float, nullable=False)
    predicted_yards: Mapped[float] = mapped_column(Float, nullable=False)
    range_low: Mapped[float] = mapped_column(Float, nullable=False)
    range_high: Mapped[float] = mapped_column(Float, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)

    player: Mapped[Player] = relationship()
