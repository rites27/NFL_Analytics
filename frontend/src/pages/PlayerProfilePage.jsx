import React, { useCallback, useEffect, useState } from "react";
import { Activity, ArrowLeft, Award, GitCompare, Shield, Target } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchPlayerCareer,
  fetchPlayerGames,
  fetchPlayerProfile,
  fetchPlayerSeasons,
} from "../services/api";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable } from "../components/ui/DataTable";
import { FilterBar } from "../components/ui/FilterBar";
import { StatCard } from "../components/ui/StatCard";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateViews";
import { getPositionRole } from "../utils/positionRoles";

const PHASE_OPTIONS = [
  { value: "REG", label: "Regular Season" },
  { value: "POST", label: "Postseason" },
  { value: "ALL", label: "All Games" },
];

function formatHeight(inches) {
  if (!inches) return "—";
  const feet = Math.floor(inches / 12);
  const rem = inches % 12;
  return `${feet}'${rem}"`;
}

function computeFactualInsights({ posGroup, t, pg, seasonsItems, recentGames }) {
  if (!t) return null;

  // 1. Recent 3 recorded games average (primary position stat)
  const sample = (recentGames || []).slice(0, 3);
  let recentSummary = "No recorded games available for this phase.";
  if (sample.length > 0) {
    const avg = (key) =>
      (sample.reduce((sum, g) => sum + Number(g[key] || 0), 0) / sample.length).toFixed(1);
    if (posGroup === "QB") {
      recentSummary = `${avg("passing_yards")} passing yds/game across last ${sample.length} recorded game${sample.length > 1 ? "s" : ""}`;
    } else if (posGroup === "RB") {
      recentSummary = `${avg("rushing_yards")} rushing yds/game across last ${sample.length} recorded game${sample.length > 1 ? "s" : ""}`;
    } else if (posGroup === "WR" || posGroup === "TE") {
      recentSummary = `${avg("receiving_yards")} receiving yds/game (${avg("receptions")} catches/game) across last ${sample.length} recorded game${sample.length > 1 ? "s" : ""}`;
    } else if (posGroup === "DL" || posGroup === "LB" || posGroup === "DB") {
      recentSummary = `${avg("def_tackles_solo")} solo tackles/game (${avg("def_sacks")} sacks/game) across last ${sample.length} recorded game${sample.length > 1 ? "s" : ""}`;
    } else if (posGroup === "SPEC") {
      recentSummary = `${avg("fg_made")} FG made/game across last ${sample.length} recorded game${sample.length > 1 ? "s" : ""}`;
    } else {
      recentSummary = `Recorded stats in ${sample.length} recent game${sample.length > 1 ? "s" : ""}`;
    }
  }

  // 2. Peak season by primary position metric
  let peakSeasonSummary = "No season breakdown available.";
  if (seasonsItems && seasonsItems.length > 0) {
    let metricKey = "receiving_yards";
    let metricLabel = "receiving yards";
    if (posGroup === "QB") {
      metricKey = "passing_yards";
      metricLabel = "passing yards";
    } else if (posGroup === "RB") {
      metricKey = "rushing_yards";
      metricLabel = "rushing yards";
    } else if (posGroup === "DL" || posGroup === "LB" || posGroup === "DB") {
      metricKey = "def_tackles_solo";
      metricLabel = "solo tackles";
    } else if (posGroup === "SPEC") {
      metricKey = "fg_made";
      metricLabel = "field goals made";
    }
    const peak = [...seasonsItems].sort(
      (a, b) => Number(b[metricKey] || 0) - Number(a[metricKey] || 0)
    )[0];
    if (peak) {
      peakSeasonSummary = `${peak.season} (${Number(peak[metricKey] || 0).toLocaleString()} ${metricLabel} in ${peak.games_with_stats} games with recorded stats)`;
    }
  }

  // 3. Notable factual efficiency metric (only when denominator is sufficient)
  let efficiencySummary =
    "Insufficient qualifying statistical volume for an efficiency summary.";
  if (posGroup === "QB" && t.attempts >= 20) {
    const compPct = ((t.completions / t.attempts) * 100).toFixed(1);
    const tdInt =
      t.passing_interceptions > 0
        ? `${(t.passing_tds / t.passing_interceptions).toFixed(2)}:1 TD/INT`
        : `${t.passing_tds}:0 TD/INT`;
    efficiencySummary = `${compPct}% completion rate (${t.completions.toLocaleString()}/${t.attempts.toLocaleString()}) · ${tdInt}${
      pg?.yards_per_attempt != null ? ` · ${pg.yards_per_attempt} yds/attempt` : ""
    }`;
  } else if (posGroup === "RB" && t.carries >= 20) {
    efficiencySummary = `${pg?.yards_per_carry ?? "—"} yards per carry across ${t.carries.toLocaleString()} carries · ${t.rushing_tds} rushing TDs`;
  } else if ((posGroup === "WR" || posGroup === "TE") && t.targets >= 10) {
    efficiencySummary = `${pg?.catch_rate_pct ?? "—"}% catch rate (${t.receptions.toLocaleString()}/${t.targets.toLocaleString()} targets)${
      pg?.yards_per_reception != null ? ` · ${pg.yards_per_reception} yds/catch` : ""
    }`;
  } else if (
    (posGroup === "DL" || posGroup === "LB" || posGroup === "DB") &&
    (t.def_tackles_solo > 0 || t.def_sacks > 0 || t.def_interceptions > 0)
  ) {
    efficiencySummary = `${pg?.def_tackles_solo_pg ?? 0} solo tackles/game · ${t.def_sacks} sacks · ${t.def_pass_defended} passes defended · ${t.def_interceptions} INTs`;
  } else if (posGroup === "SPEC" && t.fg_att >= 5) {
    const fgPct = ((t.fg_made / t.fg_att) * 100).toFixed(1);
    const patPart =
      t.pat_att > 0
        ? ` · ${((t.pat_made / t.pat_att) * 100).toFixed(1)}% PAT (${t.pat_made}/${t.pat_att})`
        : "";
    efficiencySummary = `${fgPct}% field goal accuracy (${t.fg_made}/${t.fg_att})${patPart}`;
  }

  return { recentSummary, peakSeasonSummary, efficiencySummary };
}

export function PlayerProfilePage() {
  const { gsisId } = useParams();

  const [seasonType, setSeasonType] = useState("REG");
  const [gameSeason, setGameSeason] = useState("");
  const [gamePage, setGamePage] = useState(1);

  const [profile, setProfile] = useState(null);
  const [career, setCareer] = useState(null);
  const [seasons, setSeasons] = useState(null);
  const [games, setGames] = useState(null);
  const [recentGames, setRecentGames] = useState([]);

  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingStats, setLoadingStats] = useState(true);
  const [profileError, setProfileError] = useState(null);
  const [statsError, setStatsError] = useState(null);

  const loadProfile = useCallback(async () => {
    setLoadingProfile(true);
    setProfileError(null);
    try {
      const data = await fetchPlayerProfile(gsisId);
      setProfile(data);
    } catch (err) {
      setProfileError(err);
    } finally {
      setLoadingProfile(false);
    }
  }, [gsisId]);

  const loadCareerAndSeasons = useCallback(async () => {
    setLoadingStats(true);
    setStatsError(null);
    try {
      const [carRes, seaRes, recentRes] = await Promise.all([
        fetchPlayerCareer(gsisId, { seasonType }),
        fetchPlayerSeasons(gsisId, { seasonType }),
        fetchPlayerGames(gsisId, { seasonType, page: 1, pageSize: 3 }).catch(() => ({
          items: [],
        })),
      ]);
      setCareer(carRes);
      setSeasons(seaRes);
      setRecentGames(recentRes?.items || []);
    } catch (err) {
      setStatsError(err.message || "Failed to load player statistics.");
    } finally {
      setLoadingStats(false);
    }
  }, [gsisId, seasonType]);

  const loadGames = useCallback(async () => {
    try {
      const res = await fetchPlayerGames(gsisId, {
        season: gameSeason ? Number(gameSeason) : undefined,
        seasonType,
        page: gamePage,
        pageSize: 10,
      });
      setGames(res);
    } catch {
      setGames(null);
    }
  }, [gsisId, gameSeason, seasonType, gamePage]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!profileError) {
      loadCareerAndSeasons();
    }
  }, [profileError, loadCareerAndSeasons]);

  useEffect(() => {
    if (!profileError) {
      loadGames();
    }
  }, [profileError, loadGames]);

  if (loadingProfile) {
    return <LoadingState message="Loading player profile..." />;
  }

  if (profileError) {
    return (
      <div className="space-y-4">
        <Link
          to="/players"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Player Explorer
        </Link>
        <ErrorState
          title={profileError.status === 404 ? "Player Not Found" : "Could not load player"}
          message={profileError.message}
          onRetry={profileError.status === 404 ? undefined : loadProfile}
        />
      </div>
    );
  }

  const t = career?.totals;
  const pg = career?.per_game_with_stats;
  const posGroup = profile.position_group;
  const phaseLabel =
    seasonType === "REG"
      ? "Regular Season"
      : seasonType === "POST"
      ? "Postseason"
      : "All Games";
  const hasPassing = Boolean(
    t && (posGroup === "QB" || t.attempts > 0 || t.passing_yards !== 0 || t.passing_tds > 0)
  );
  const hasRushing = Boolean(
    t &&
      (posGroup === "RB" ||
        (posGroup === "QB"
          ? t.carries > 0 || t.rushing_yards !== 0 || t.rushing_tds > 0
          : t.carries >= 10 || t.rushing_yards >= 25 || t.rushing_tds > 0))
  );
  const hasReceiving = Boolean(
    t &&
      (posGroup === "WR" ||
        posGroup === "TE" ||
        (posGroup === "RB"
          ? t.targets > 0 || t.receptions > 0 || t.receiving_yards !== 0 || t.receiving_tds > 0
          : t.targets >= 10 || t.receiving_yards >= 50 || t.receiving_tds > 0))
  );
  const hasDefense = Boolean(
    t &&
      (posGroup === "DL" ||
        posGroup === "LB" ||
        posGroup === "DB" ||
        t.def_tackles_solo > 0 ||
        t.def_sacks > 0 ||
        t.def_interceptions > 0)
  );
  const hasKicking = Boolean(
    t && (posGroup === "SPEC" || t.fg_att > 0 || t.pat_att > 0)
  );

  const seasonColumns = [
    { key: "season", label: "Season" },
    { key: "team", label: "Team" },
    { key: "games_with_stats", label: "Games with Recorded Stats", align: "right" },
    ...(hasPassing
      ? [
          { key: "passing_yards", label: "Passing Yards", align: "right", render: (r) => r.passing_yards.toLocaleString() },
          { key: "passing_tds", label: "Passing TD", align: "right" },
          { key: "passing_interceptions", label: "PASS INT", align: "right" },
        ]
      : []),
    ...(hasRushing
      ? [
          { key: "rushing_yards", label: "Rushing Yards", align: "right", render: (r) => r.rushing_yards.toLocaleString() },
          { key: "rushing_tds", label: "Rushing TD", align: "right" },
        ]
      : []),
    ...(hasReceiving
      ? [
          { key: "receptions", label: "Receptions", align: "right" },
          { key: "receiving_yards", label: "Receiving Yards", align: "right", render: (r) => r.receiving_yards.toLocaleString() },
          { key: "receiving_tds", label: "Receiving TD", align: "right" },
        ]
      : []),
    ...(hasDefense
      ? [
          { key: "def_tackles_solo", label: "Solo Tackles", align: "right" },
          { key: "def_sacks", label: "Sacks", align: "right" },
          { key: "def_interceptions", label: "DEF INT", align: "right" },
        ]
      : []),
    ...(hasKicking
      ? [
          { key: "fg_made", label: "Field Goals", align: "right", render: (r) => `${r.fg_made}/${r.fg_att}` },
        ]
      : []),
  ];

  const gameColumns = [
    { key: "season", label: "Season" },
    { key: "week", label: "Week" },
    {
      key: "season_type",
      label: "Phase",
      render: (r) =>
        r.season_type === "REG"
          ? "Regular Season"
          : r.season_type === "POST"
          ? "Postseason"
          : r.season_type || "—",
    },
    { key: "gameday", label: "Game Date" },
    {
      key: "matchup",
      label: "Matchup",
      render: (r) => `${r.team} vs ${r.opponent_team || "—"}`,
    },
    {
      key: "score",
      label: "Final Score",
      render: (r) =>
        r.home_score !== null && r.away_score !== null
          ? `${r.away_team} ${r.away_score}–${r.home_score} ${r.home_team}`
          : "—",
    },
    ...(hasPassing
      ? [
          { key: "passing_yards", label: "Pass Yards", align: "right" },
          { key: "passing_tds", label: "Pass TD", align: "right" },
          { key: "passing_interceptions", label: "PASS INT", align: "right" },
        ]
      : []),
    ...(hasRushing
      ? [
          { key: "rushing_yards", label: "Rush Yards", align: "right" },
          { key: "rushing_tds", label: "Rush TD", align: "right" },
        ]
      : []),
    ...(hasReceiving
      ? [
          { key: "receptions", label: "Receptions", align: "right" },
          { key: "receiving_yards", label: "Rec Yards", align: "right" },
          { key: "receiving_tds", label: "Rec TD", align: "right" },
        ]
      : []),
    ...(hasDefense
      ? [
          { key: "def_tackles_solo", label: "Tackles", align: "right" },
          { key: "def_sacks", label: "Sacks", align: "right" },
          { key: "def_interceptions", label: "DEF INT", align: "right" },
        ]
      : []),
    ...(hasKicking
      ? [
          { key: "fg_made", label: "FG Made", align: "right" },
        ]
      : []),
  ];

  const roleInfo = getPositionRole(posGroup);
  const completionPct =
    t && t.attempts > 0 ? ((t.completions / t.attempts) * 100).toFixed(1) : null;
  const tdIntRatio =
    t && t.attempts > 0
      ? t.passing_interceptions > 0
        ? `${(t.passing_tds / t.passing_interceptions).toFixed(2)}:1`
        : `${t.passing_tds}:0`
      : null;
  const fgPct = t && t.fg_att > 0 ? ((t.fg_made / t.fg_att) * 100).toFixed(1) : null;
  const patPct = t && t.pat_att > 0 ? ((t.pat_made / t.pat_att) * 100).toFixed(1) : null;
  const factualInsights = computeFactualInsights({
    posGroup,
    t,
    pg,
    seasonsItems: seasons?.items,
    recentGames,
  });

  return (
    <div className="space-y-6">
      <Link
        to="/players"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Player Explorer
      </Link>

      {/* Player Bio Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-4">
            {profile.headshot ? (
              <img
                src={profile.headshot}
                alt={profile.display_name}
                className="h-20 w-20 rounded-2xl border border-slate-200 bg-slate-100 object-cover"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-blue-50 text-xl font-bold text-blue-900">
                {profile.latest_team}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-bold text-slate-900">
                  {profile.display_name}
                </h2>
                <span className="rounded-md bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                  {profile.position || profile.position_group || "N/A"}
                </span>
                <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {roleInfo.unit}
                </span>
                {profile.jersey_number && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                    #{profile.jersey_number}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {profile.team_info?.team_name || profile.latest_team} · Status:{" "}
                {profile.status === "ACT"
                  ? "Active"
                  : profile.status === "INA"
                  ? "Inactive"
                  : profile.status || "—"}{" "}
                · Seasons {profile.rookie_season}–{profile.last_season}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                <strong>{roleInfo.name}:</strong> {roleInfo.responsibility}
              </p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                <span>Height: {formatHeight(profile.height)}</span>
                <span>Weight: {profile.weight ? `${profile.weight} lbs` : "—"}</span>
                <span>College: {profile.college_name || "—"}</span>
                <span>Birth Date: {profile.birth_date || "—"}</span>
                {profile.draft_year && (
                  <span>
                    Draft: {profile.draft_year} Rd {profile.draft_round} Pick {profile.draft_pick} ({profile.draft_team})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start md:self-center">
            <Link
              to={`/compare?player=${encodeURIComponent(profile.gsis_id)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition hover:bg-blue-100"
            >
              <GitCompare className="h-3.5 w-3.5" />
              Compare Player
            </Link>
            {profile.team_info?.team_logo_espn && (
              <Link
                to={`/teams/${encodeURIComponent(profile.latest_team)}`}
                title={`View ${profile.team_info.team_name}`}
              >
                <img
                  src={profile.team_info.team_logo_espn}
                  alt={profile.team_info.team_name}
                  className="h-14 w-14 object-contain"
                />
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Phase Filter & Section Jump Links */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Career & Season Statistics (2015–2026)
          </h3>
          {career && career.games_with_stats > 0 && (
            <nav aria-label="Profile sections" className="mt-2 flex flex-wrap gap-2">
              <a
                href="#career-summary"
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                Career Summary
              </a>
              <a
                href="#season-breakdown"
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                Season Breakdown
              </a>
              <a
                href="#game-log"
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
              >
                Game Log
              </a>
            </nav>
          )}
        </div>
        <FilterBar
          seasonType={seasonType}
          onSeasonTypeChange={(val) => {
            setSeasonType(val);
            setGamePage(1);
          }}
          seasonTypes={PHASE_OPTIONS}
        />
      </div>

      {loadingStats && <LoadingState message="Loading career statistics..." />}

      {!loadingStats && statsError && (
        <ErrorState
          title="Could not load player statistics"
          message={statsError}
          onRetry={loadCareerAndSeasons}
        />
      )}

      {!loadingStats && !statsError && career && (
        <>
          {career.games_with_stats === 0 ? (
            <EmptyState
              title="No recorded statistics for this phase"
              description={`${profile.display_name} has 0 games with tracked statistics in ${phaseLabel} (2015–2026).`}
            />
          ) : (
            <>
              {/* Career KPI Cards */}
              <div id="career-summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  title="Games with Recorded Stats"
                  value={career.games_with_stats}
                  subtitle={`${phaseLabel} (2015–2026)`}
                  icon={Activity}
                  tooltip="Distinct games where this player recorded at least one official statistic (pass, rush, target, tackle, or kick). Games played without a recorded stat are not counted."
                />
                {hasPassing && (
                  <StatCard
                    title="Passing"
                    value={`${t.passing_yards.toLocaleString()} yds`}
                    subtitle={`${t.passing_tds} TDs · ${t.passing_interceptions} INTs${
                      completionPct !== null ? ` · ${completionPct}% Comp` : ""
                    }${tdIntRatio !== null ? ` · ${tdIntRatio} TD/INT` : ""}${
                      pg?.yards_per_attempt != null ? ` · ${pg.yards_per_attempt} Y/A` : ""
                    }`}
                    icon={Target}
                  />
                )}
                {hasRushing && (
                  <StatCard
                    title="Rushing"
                    value={`${t.rushing_yards.toLocaleString()} yds`}
                    subtitle={`${t.carries.toLocaleString()} carries · ${t.rushing_tds} TDs${
                      pg?.yards_per_carry != null ? ` · ${pg.yards_per_carry} Yards/Carry` : ""
                    }`}
                    icon={Award}
                  />
                )}
                {hasReceiving && (
                  <StatCard
                    title="Receiving"
                    value={`${t.receiving_yards.toLocaleString()} yds`}
                    subtitle={`${t.receptions.toLocaleString()}/${t.targets.toLocaleString()} catches · ${t.receiving_tds} TDs${
                      pg?.catch_rate_pct != null ? ` · ${pg.catch_rate_pct}% Catch Rate` : ""
                    }`}
                    icon={Shield}
                  />
                )}
              </div>

              {(hasDefense || hasKicking) && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {hasDefense && (
                    <StatCard
                      title="Defensive Totals"
                      value={`${t.def_tackles_solo.toLocaleString()} solo tackles`}
                      subtitle={`${t.def_tackle_assists.toLocaleString()} assisted · ${t.def_sacks} sacks · ${t.def_interceptions} INTs · ${t.def_pass_defended} passes defended · ${t.def_tds} TDs`}
                    />
                  )}
                  {hasKicking && (
                    <StatCard
                      title="Special Teams Kicking"
                      value={`${t.fg_made}/${t.fg_att} Field Goals${
                        fgPct !== null ? ` (${fgPct}%)` : ""
                      }`}
                      subtitle={`${t.pat_made}/${t.pat_att} Extra Points${
                        patPct !== null ? ` (${patPct}%)` : ""
                      }${fgPct === null ? " · No FG attempts recorded" : ""}`}
                    />
                  )}
                </div>
              )}

              {/* Factual Performance Insights */}
              {factualInsights && (
                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h4 className="text-sm font-semibold text-slate-900">
                    Historical Performance Insights ({phaseLabel})
                  </h4>
                  <div className="mt-3 grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="font-semibold text-slate-700">Recent 3-Game Form</p>
                      <p className="mt-1 text-slate-800">{factualInsights.recentSummary}</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="font-semibold text-slate-700">Peak Recorded Season</p>
                      <p className="mt-1 text-slate-800">{factualInsights.peakSeasonSummary}</p>
                    </div>
                    <div className="rounded-lg bg-slate-50 p-3">
                      <p className="font-semibold text-slate-700">Efficiency Summary</p>
                      <p className="mt-1 text-slate-800">{factualInsights.efficiencySummary}</p>
                    </div>
                  </div>
                </section>
              )}

              {/* Season Trend Chart */}
              {seasons?.items?.length > 0 && (hasPassing || hasRushing || hasReceiving) && (
                <ChartCard
                  title="Season-by-Season Yardage Trend"
                  subtitle={`Yearly yardage totals (${phaseLabel})`}
                  unit="Yards"
                  tooltip="Totals aggregated across games with recorded stats in each season."
                  takeaway={factualInsights?.peakSeasonSummary ? `Peak season: ${factualInsights.peakSeasonSummary}.` : undefined}
                >
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={seasons.items}
                        margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis
                          dataKey="season"
                          stroke="#64748B"
                          fontSize={12}
                          interval="preserveStartEnd"
                          minTickGap={20}
                        />
                        <YAxis stroke="#64748B" fontSize={12} />
                        <Tooltip
                          formatter={(value, name) => [
                            `${Number(value).toLocaleString()} yds`,
                            name,
                          ]}
                          contentStyle={{
                            backgroundColor: "#FFFFFF",
                            borderColor: "#E2E8F0",
                            borderRadius: "8px",
                            fontSize: "12px",
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: "12px" }} />
                        {hasPassing && (
                          <Line
                            type="monotone"
                            dataKey="passing_yards"
                            name="Passing Yards"
                            stroke="#1E3A8A"
                            strokeWidth={2.5}
                            dot={{ r: 3 }}
                          />
                        )}
                        {hasRushing && (
                          <Line
                            type="monotone"
                            dataKey="rushing_yards"
                            name="Rushing Yards"
                            stroke="#0284C7"
                            strokeWidth={2.5}
                            dot={{ r: 3 }}
                          />
                        )}
                        {hasReceiving && (
                          <Line
                            type="monotone"
                            dataKey="receiving_yards"
                            name="Receiving Yards"
                            stroke="#0D9488"
                            strokeWidth={2.5}
                            dot={{ r: 3 }}
                          />
                        )}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              )}

              {/* Season Breakdown Table */}
              <div id="season-breakdown" className="space-y-2">
                <h4 className="text-base font-semibold text-slate-900">
                  Season-by-Season Breakdown
                </h4>
                <DataTable
                  columns={seasonColumns}
                  rows={seasons?.items || []}
                  rowKey={(r) => `${r.season}-${r.team}`}
                />
              </div>

              {/* Match-wise Game Log */}
              <div id="game-log" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="text-base font-semibold text-slate-900">
                    Match-Wise Game Log
                  </h4>
                  <select
                    value={gameSeason}
                    aria-label="Filter game log by season"
                    onChange={(e) => {
                      setGameSeason(e.target.value);
                      setGamePage(1);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="">All Seasons</option>
                    {profile.seasons_with_stats.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <DataTable
                  columns={gameColumns}
                  rows={games?.items || []}
                  rowKey={(r) => r.game_id}
                  emptyTitle="No game logs found"
                  emptyDescription="Try switching Season Phase to All Games or selecting All Seasons."
                  page={games?.page || 1}
                  totalPages={games?.total_pages || 0}
                  onPageChange={setGamePage}
                />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
