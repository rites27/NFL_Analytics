import React, { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowRight, Shield, Sparkles, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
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
  fetchDashboardOverview,
  fetchHistoricalAnalytics,
  fetchMLUpcoming,
} from "../services/api";
import { ChartCard } from "../components/ui/ChartCard";
import { FilterBar } from "../components/ui/FilterBar";
import { MetricTooltip } from "../components/ui/MetricTooltip";
import { StatCard } from "../components/ui/StatCard";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateViews";

const DASHBOARD_PHASE_OPTIONS = [
  { value: "REG", label: "Regular Season" },
  { value: "POST", label: "Postseason" },
  { value: "ALL", label: "All Games" },
];

const UPCOMING_TARGET_LABELS = {
  passing_yards: "Passing yds",
  rushing_yards: "Rushing yds",
  receiving_yards: "Receiving yds",
};

function LeaderHighlightCard({ title, unit, leader }) {
  if (!leader) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {title}
        </p>
        <p className="mt-3 text-sm text-slate-500">
          No qualifying player recorded for this filter.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:shadow-md">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {title}
        </p>
        <Link
          to={`/players/${encodeURIComponent(leader.player_id)}`}
          aria-label={`View ${leader.display_name} profile`}
          className="text-slate-400 transition hover:text-blue-700"
        >
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <div className="mt-3 flex items-center gap-3.5">
        {leader.headshot ? (
          <Link to={`/players/${encodeURIComponent(leader.player_id)}`}>
            <img
              src={leader.headshot}
              alt={leader.display_name}
              className="h-12 w-12 rounded-full border border-slate-200 bg-slate-100 object-cover"
            />
          </Link>
        ) : (
          <Link
            to={`/teams/${encodeURIComponent(leader.team)}`}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-800"
          >
            {leader.team}
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <Link
            to={`/players/${encodeURIComponent(leader.player_id)}`}
            className="block truncate text-base font-bold text-slate-900 hover:text-blue-800 hover:underline"
          >
            {leader.display_name}
          </Link>
          <p className="text-xs text-slate-500">
            <Link
              to={`/teams/${encodeURIComponent(leader.team)}`}
              className="font-medium text-blue-700 hover:underline"
            >
              {leader.team}
            </Link>{" "}
            · {leader.position || "N/A"}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
        <div>
          <span className="text-2xl font-bold text-blue-800">
            {Number(leader.stat_value).toLocaleString()}
          </span>
          <span className="ml-1.5 text-xs font-medium text-slate-500">
            {unit}
          </span>
        </div>
        <span className="flex items-center text-xs text-slate-600">
          <span>{leader.games_with_stats} Games with Recorded Stats</span>
          <MetricTooltip
            label="Games with Recorded Stats"
            text="Number of distinct games where this player recorded at least one official statistic (pass, rush, target, tackle, or kick). Games played without a recorded stat are not counted."
          />
        </span>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const [season, setSeason] = useState(null);
  const [seasonType, setSeasonType] = useState("REG");
  const [overview, setOverview] = useState(null);
  const [historical, setHistorical] = useState(null);
  const [upcomingState, setUpcomingState] = useState({
    items: [],
    total: 0,
    season: null,
    week: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const skipNextReloadRef = useRef(false);

  // Load historical position insights and top Passing/Rushing/Receiving upcoming estimates once on mount.
  useEffect(() => {
    let active = true;
    Promise.all([
      fetchHistoricalAnalytics().catch(() => null),
      fetchMLUpcoming({ target: "passing_yards", page: 1, pageSize: 1 }).catch(() => null),
      fetchMLUpcoming({ target: "rushing_yards", page: 1, pageSize: 1 }).catch(() => null),
      fetchMLUpcoming({ target: "receiving_yards", page: 1, pageSize: 1 }).catch(() => null),
    ]).then(([histData, passRes, rushRes, recRes]) => {
      if (!active) return;
      setHistorical(histData);
      const previewItems = [
        passRes?.items?.[0],
        rushRes?.items?.[0],
        recRes?.items?.[0],
      ].filter(Boolean);
      const totalCount =
        (passRes?.total || 0) + (rushRes?.total || 0) + (recRes?.total || 0);
      const metaSource = passRes || rushRes || recRes;
      setUpcomingState({
        items: previewItems,
        total: totalCount,
        season: metaSource?.season ?? null,
        week: metaSource?.week ?? null,
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const ovData = await fetchDashboardOverview({ season, seasonType });
      setOverview(ovData);
      if (season === null && ovData?.season) {
        skipNextReloadRef.current = true;
        setSeason(ovData.season);
      }
    } catch (err) {
      if (err?.status === 404) {
        setOverview(null);
        setNotFound(true);
      } else {
        setError(err.message || "Failed to load dashboard data.");
      }
    } finally {
      setLoading(false);
    }
  }, [season, seasonType]);

  useEffect(() => {
    if (skipNextReloadRef.current) {
      skipNextReloadRef.current = false;
      return;
    }
    loadData();
  }, [loadData]);

  const posAnalytics = historical?.position_analytics;

  const historicalRange = (() => {
    const covered = historical?.seasons_covered;
    if (covered && covered.length > 0) {
      return `${covered[0]}–${covered[covered.length - 1]}`;
    }
    const trends = historical?.season_trends;
    if (trends && trends.length > 0) {
      return `${trends[0].season}–${trends[trends.length - 1].season}`;
    }
    return "Historical";
  })();

  const scoringRange = (() => {
    const trend = overview?.scoring_trend;
    if (trend && trend.length > 0) {
      return `${trend[0].season}–${trend[trend.length - 1].season}`;
    }
    return "2015–2026";
  })();

  const scoringTakeaway = (() => {
    const trend = overview?.scoring_trend;
    if (!trend || trend.length === 0) return null;
    const peak = [...trend].sort(
      (a, b) => Number(b.avg_total_points) - Number(a.avg_total_points)
    )[0];
    const latest = trend[trend.length - 1];
    return `Highest average scoring was in ${peak.season} (${Number(peak.avg_total_points).toFixed(1)} pts/game); the latest season (${latest.season}) averaged ${Number(latest.avg_total_points).toFixed(1)} pts/game.`;
  })();

  const yardageTakeaway = (() => {
    const trends = historical?.season_trends;
    if (!trends || trends.length === 0) return null;
    const latest = trends[trends.length - 1];
    return `In ${latest.season}, teams averaged ${Number(latest.avg_team_passing_yards).toFixed(1)} passing yds vs. ${Number(latest.avg_team_rushing_yards).toFixed(1)} rushing yds per game.`;
  })();

  return (
    <div className="space-y-6">
      {/* Header & Supported Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Player Performance Dashboard
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Explore top NFL player performers, upcoming match estimates, and historical trends.
          </p>
        </div>
        <FilterBar
          season={season ?? overview?.season ?? 2026}
          onSeasonChange={setSeason}
          seasonType={seasonType}
          onSeasonTypeChange={setSeasonType}
          seasonTypes={DASHBOARD_PHASE_OPTIONS}
        />
      </div>

      {loading && <LoadingState message="Loading player performance data..." />}

      {!loading && error && (
        <ErrorState
          title="Unable to Load Dashboard Data"
          message={error}
          onRetry={loadData}
        />
      )}

      {!loading && !error && (notFound || !overview) && (
        <EmptyState
          title={
            seasonType === "POST"
              ? `No postseason games recorded for ${season ?? "this season"} yet`
              : "No dashboard data found"
          }
          description={
            seasonType === "POST"
              ? "Postseason playoffs for this season have not started or been recorded yet. Switch Season Phase to Regular Season or select an earlier season."
              : "No games or statistics matched the selected season and phase."
          }
        />
      )}

      {!loading && !error && overview && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              title={`${overview.season} ${
                overview.season_type === "REG"
                  ? "Regular Season"
                  : overview.season_type === "POST"
                  ? "Postseason"
                  : "All"
              } Games`}
              value={overview.total_games_in_season.toLocaleString()}
              subtitle={
                overview.season_type === "REG"
                  ? "Regular Season"
                  : overview.season_type === "POST"
                  ? "Postseason"
                  : "Regular & Postseason"
              }
              icon={Activity}
              tooltip="Total scheduled and completed NFL games in the selected season and phase."
            />
            <StatCard
              title="Active Teams"
              value={overview.active_teams_count}
              subtitle={`Teams with ${overview.season} statistics`}
              icon={Shield}
              tooltip="Number of NFL teams with recorded games or statistics in the selected season."
            />
            <StatCard
              title="Upcoming Match Estimates"
              value={upcomingState.total ? upcomingState.total.toLocaleString() : "—"}
              subtitle={
                upcomingState.season && upcomingState.week
                  ? `Week ${upcomingState.week} (${upcomingState.season}) active players`
                  : "No upcoming week synced"
              }
              icon={Sparkles}
              tooltip="Active-roster players with estimated yardage for the next regular-season week."
            />
          </div>

          {/* Top Player Performers */}
          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                {overview.season}{" "}
                {overview.season_type === "REG"
                  ? "Regular Season"
                  : overview.season_type === "POST"
                  ? "Postseason"
                  : "All Games"}{" "}
                Top Player Performers
              </h3>
              <Link
                to="/leaders"
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                View Full Leaderboards →
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <LeaderHighlightCard
                title="Passing Yards Leader"
                unit="yards"
                leader={overview.passing_leader}
              />
              <LeaderHighlightCard
                title="Rushing Yards Leader"
                unit="yards"
                leader={overview.rushing_leader}
              />
              <LeaderHighlightCard
                title="Receiving Yards Leader"
                unit="yards"
                leader={overview.receiving_leader}
              />
            </div>
          </div>
        </>
      )}

      {/* Upcoming Match Estimates Preview (shown whenever available, even if selected phase is empty) */}
      {!loading && !error && upcomingState.items.length > 0 && (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Upcoming Match Estimates — Week {upcomingState.week} ({upcomingState.season})
              </h3>
              <p className="text-xs text-slate-500">
                Top estimated performers across Passing, Rushing, and Receiving yards.
              </p>
            </div>
            <Link
              to="/ml"
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              View All Predictions →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {upcomingState.items.map((item) => (
              <div
                key={`${item.player_id}-${item.target}`}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-blue-300 hover:shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                    {item.position_group} · {item.team}
                  </span>
                  <span className="text-xs text-slate-500">
                    {item.is_home ? `vs ${item.opponent_team}` : `@ ${item.opponent_team}`} · {item.gameday}
                  </span>
                </div>
                <Link
                  to={`/players/${encodeURIComponent(item.player_id)}`}
                  className="mt-2 block truncate text-base font-bold text-slate-900 hover:text-blue-800 hover:underline"
                >
                  {item.player_name}
                </Link>
                <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-slate-100 pt-2">
                  <div>
                    <span className="text-xl font-bold text-blue-800">
                      {Number(item.predicted_yards).toFixed(1)}
                    </span>
                    <span className="ml-1.5 text-xs text-slate-500">
                      {UPCOMING_TARGET_LABELS[item.target] || "yds"} est.
                    </span>
                  </div>
                  <span className="inline-flex items-center text-xs text-slate-500">
                    <span>
                      Range: {Number(item.range_low).toFixed(0)}–{Number(item.range_high).toFixed(0)} yds
                    </span>
                    <MetricTooltip
                      label="Estimated Range"
                      text="Expected range based on 2024–2025 model error bands (clamped at 0 yards). This is an educational estimate, not a guarantee."
                    />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Historical Player Position Insights (shown whenever available) */}
      {!loading && !error && posAnalytics && (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Historical Player Position Insights ({historicalRange} Regular Season)
              </h3>
              <p className="text-xs text-slate-500">
                Historical position-wise averages across {historicalRange} regular-season games — showing typical past performance by position, not individual player predictions.
              </p>
            </div>
            <Link
              to="/rules#player-positions"
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Position Guide →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-blue-800">Quarterback</p>
              <p className="mt-1.5 text-xl font-bold text-slate-900">
                {posAnalytics.QB?.passing_yards_dist?.mean ?? "—"} yds/game
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-slate-500">
                <span className="inline-flex items-center">
                  Completion: {posAnalytics.QB?.completion_pct ?? "—"}%
                  <MetricTooltip
                    label="Completion Percentage"
                    text="Percentage of thrown passes caught by a teammate. Higher values show more accurate passing."
                  />
                </span>
                <span>·</span>
                <span className="inline-flex items-center">
                  TD Rate: {posAnalytics.QB?.td_pct ?? "—"}%
                  <MetricTooltip
                    label="Touchdown Rate"
                    text="Percentage of pass attempts that result in a touchdown. Shows how often passes lead to scores."
                  />
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-blue-800">Running Back</p>
              <p className="mt-1.5 text-xl font-bold text-slate-900">
                {posAnalytics.RB?.rushing_yards_dist?.mean ?? "—"} yds/game
              </p>
              <p className="mt-1 flex items-center text-xs text-slate-500">
                <span>Yards per Carry: {posAnalytics.RB?.yards_per_carry ?? "—"} yds</span>
                <MetricTooltip
                  label="Yards per Carry"
                  text="Average rushing yards gained each time a player runs with the ball. Helpful for measuring rushing efficiency."
                />
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-blue-800">Wide Receiver</p>
              <p className="mt-1.5 text-xl font-bold text-slate-900">
                {posAnalytics.WR?.receiving_yards_dist?.mean ?? "—"} yds/game
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-slate-500">
                <span className="inline-flex items-center">
                  Catch Rate: {posAnalytics.WR?.catch_rate_pct ?? "—"}%
                  <MetricTooltip
                    label="Catch Rate"
                    text="Percentage of passes thrown toward a receiver (targets) that are caught. Shows reliability in the passing game."
                  />
                </span>
                <span>·</span>
                <span className="inline-flex items-center">
                  Yds/Rec: {posAnalytics.WR?.yards_per_reception ?? "—"}
                  <MetricTooltip
                    label="Yards per Reception"
                    text="Average yards gained on each completed catch. Higher values indicate deeper downfield or big-play catches."
                  />
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold text-blue-800">Tight End</p>
              <p className="mt-1.5 text-xl font-bold text-slate-900">
                {posAnalytics.TE?.receiving_yards_dist?.mean ?? "—"} yds/game
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-1 text-xs text-slate-500">
                <span className="inline-flex items-center">
                  Catch Rate: {posAnalytics.TE?.catch_rate_pct ?? "—"}%
                  <MetricTooltip
                    label="Catch Rate"
                    text="Percentage of passes thrown toward a Tight End (targets) that are caught."
                  />
                </span>
                <span>·</span>
                <span className="inline-flex items-center">
                  Yds/Target: {posAnalytics.TE?.yards_per_target ?? "—"}
                  <MetricTooltip
                    label="Yards per Target"
                    text="Average receiving yards gained per pass thrown toward the player (including incomplete targets)."
                  />
                </span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Light-Theme Super Bowl Spotlight */}
      {!loading && !error && overview?.latest_super_bowl && (
        <section className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 via-white to-slate-50 p-6 text-slate-900 shadow-xs">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-900">
                  <Trophy className="h-3.5 w-3.5 text-blue-700" />
                  Super Bowl Champion ({overview.latest_super_bowl.season} Season)
                </span>
                <Link
                  to="/seasons"
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  View Super Bowl History →
                </Link>
              </div>
              <h3 className="mt-3 text-xl font-bold text-slate-900 sm:text-2xl">
                <Link
                  to={`/teams/${encodeURIComponent(overview.latest_super_bowl.winner_team)}`}
                  className="hover:text-blue-800 hover:underline"
                >
                  {overview.latest_super_bowl.winner_name}
                </Link>{" "}
                ({overview.latest_super_bowl.winner_score})
                <span className="mx-2 text-base font-normal text-slate-500">defeated</span>
                <Link
                  to={`/teams/${encodeURIComponent(overview.latest_super_bowl.loser_team)}`}
                  className="hover:text-blue-800 hover:underline"
                >
                  {overview.latest_super_bowl.loser_name}
                </Link>{" "}
                ({overview.latest_super_bowl.loser_score})
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Played on {overview.latest_super_bowl.gameday} at{" "}
                {overview.latest_super_bowl.stadium}
              </p>
            </div>
            {overview.latest_super_bowl.winner_logo && (
              <img
                src={overview.latest_super_bowl.winner_logo}
                alt={overview.latest_super_bowl.winner_name}
                className="h-16 w-16 rounded-xl border border-slate-200 bg-white p-2 object-contain"
              />
            )}
          </div>
        </section>
      )}

      {/* Historical Charts */}
      {!loading && !error && (overview?.scoring_trend?.length > 0 || historical?.season_trends?.length > 0) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {overview?.scoring_trend?.length > 0 && (
            <ChartCard
              title={`League Scoring Trend (${scoringRange})`}
              subtitle="Average combined points per regular-season game"
              unit="Points per Game"
              tooltip="Combined home + away points averaged across all completed regular-season games in each season."
              takeaway={scoringTakeaway}
            >
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={overview.scoring_trend}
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
                    <YAxis
                      domain={[
                        (dataMin) => Math.max(0, Math.floor(dataMin - 5)),
                        (dataMax) => Math.ceil(dataMax + 5),
                      ]}
                      stroke="#64748B"
                      fontSize={12}
                    />
                    <Tooltip
                      formatter={(value, name) => [`${Number(value).toFixed(1)} pts`, name]}
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="avg_total_points"
                      name="Average Total Points"
                      stroke="#1D4ED8"
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: "#1D4ED8" }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          )}

          {historical?.season_trends?.length > 0 && (
            <ChartCard
              title={`Passing vs. Rushing Yardage Trend (${historicalRange})`}
              subtitle="Average yards per team-game in regular season"
              unit="Yards per Team-Game"
              tooltip="Shows how teams balance passing and rushing yards per game across seasons."
              takeaway={yardageTakeaway}
            >
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={historical.season_trends}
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
                    <YAxis domain={["auto", "auto"]} stroke="#64748B" fontSize={12} />
                    <Tooltip
                      formatter={(value, name) => [`${Number(value).toFixed(1)} yds`, name]}
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Line
                      type="monotone"
                      dataKey="avg_team_passing_yards"
                      name="Passing Yards"
                      stroke="#1E40AF"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="avg_team_rushing_yards"
                      name="Rushing Yards"
                      stroke="#0284C7"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          )}
        </div>
      )}
    </div>
  );
}
