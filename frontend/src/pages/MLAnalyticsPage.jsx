import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BrainCircuit,
  Calendar,
  Clock,
  Info,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchMLOverview,
  fetchMLPredictions,
  fetchMLUpcoming,
  fetchTeams,
} from "../services/api";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable } from "../components/ui/DataTable";
import { MetricTooltip } from "../components/ui/MetricTooltip";
import { StatCard } from "../components/ui/StatCard";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateViews";

const TARGETS = [
  {
    value: "passing_yards",
    shortLabel: "Passing Yards",
    label: "Passing Yards — Quarterbacks",
  },
  {
    value: "rushing_yards",
    shortLabel: "Rushing Yards",
    label: "Rushing Yards — Running Backs",
  },
  {
    value: "receiving_yards",
    shortLabel: "Receiving Yards",
    label: "Receiving Yards — Receivers & Tight Ends",
  },
];

const TARGET_LABEL_MAP = {
  passing_yards: "Passing Yards",
  rushing_yards: "Rushing Yards",
  receiving_yards: "Receiving Yards",
};

const UPCOMING_POSITIONS = [
  { value: "", label: "All Positions" },
  { value: "QB", label: "Quarterback" },
  { value: "RB", label: "Running Back" },
  { value: "WR", label: "Wide Receiver" },
  { value: "TE", label: "Tight End" },
];

const FEATURE_LABELS = {
  rolling_3_yards: "Prior 3-Game Yardage Avg",
  rolling_5_yards: "Prior 5-Game Yardage Avg",
  rolling_3_usage: "Prior 3-Game Usage (Att/Car/Tgt)",
  rolling_3_tds: "Prior 3-Game Touchdown Avg",
  season_expanding_avg_yards: "Season-to-Date Yardage Avg",
  opp_rolling_5_allowed: "Opponent Defense 5-Game Avg Allowed",
  is_home: "Home Game Indicator",
  div_game: "Division Matchup Indicator",
  is_indoor: "Indoor Stadium Indicator",
  week: "Season Week Number",
};

function formatTimestamp(isoString) {
  if (!isoString) return "Not yet synced";
  const normalized =
    isoString.endsWith("Z") || isoString.includes("+")
      ? isoString
      : `${isoString}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return parsed.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatYards(val) {
  if (val === null || val === undefined) return "—";
  return `${Number(val).toFixed(1)} yds`;
}

function formatReadableText(text) {
  if (!text) return text;
  return String(text)
    .replace(/\bplayer_weekly_stats\b/g, "weekly player statistics")
    .replace(/\bREG\b/g, "Regular Season");
}

export function MLAnalyticsPage() {
  const [activeTab, setActiveTab] = useState("upcoming");

  // Upcoming Match Estimator state
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [positionGroup, setPositionGroup] = useState("");
  const [team, setTeam] = useState("");
  const [page, setPage] = useState(1);
  const [teams, setTeams] = useState([]);

  const [upcomingData, setUpcomingData] = useState(null);
  const [upcomingLoading, setUpcomingLoading] = useState(true);
  const [upcomingError, setUpcomingError] = useState(null);

  // Historical Evaluation / Methodology state
  const [target, setTarget] = useState("passing_yards");
  const [season, setSeason] = useState("");
  const [overview, setOverview] = useState(null);
  const [predictions, setPredictions] = useState(null);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState(null);

  // Debounce player search and reset to page 1.
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      setDebouncedSearch((prev) => {
        if (prev !== trimmed) {
          setPage(1);
        }
        return trimmed;
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Load active NFL teams once for the Team filter.
  useEffect(() => {
    let mounted = true;
    fetchTeams({ activeOnly: true })
      .then((res) => {
        if (mounted && res?.items) {
          setTeams(res.items);
        }
      })
      .catch(() => {
        // Keep team list minimal if teams endpoint fails.
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loadUpcoming = useCallback(async () => {
    setUpcomingLoading(true);
    setUpcomingError(null);
    try {
      const res = await fetchMLUpcoming({
        positionGroup: positionGroup || undefined,
        team: team || undefined,
        search: debouncedSearch || undefined,
        page,
        pageSize: 10,
      });
      setUpcomingData(res);
    } catch (err) {
      setUpcomingError(
        err.message || "Failed to load upcoming match estimates."
      );
    } finally {
      setUpcomingLoading(false);
    }
  }, [positionGroup, team, debouncedSearch, page]);

  useEffect(() => {
    if (activeTab === "upcoming") {
      loadUpcoming();
    }
  }, [activeTab, loadUpcoming]);

  const loadEvaluation = useCallback(async () => {
    setEvalLoading(true);
    setEvalError(null);
    try {
      const [ovRes, predRes] = await Promise.all([
        fetchMLOverview(),
        fetchMLPredictions({
          target,
          season: season ? Number(season) : undefined,
          limit: 100,
        }),
      ]);
      setOverview(ovRes);
      setPredictions(predRes);
    } catch (err) {
      setEvalError(err.message || "Failed to load model evaluation results.");
    } finally {
      setEvalLoading(false);
    }
  }, [target, season]);

  useEffect(() => {
    if (activeTab === "methodology") {
      loadEvaluation();
    }
  }, [activeTab, loadEvaluation]);

  const handlePositionChange = (value) => {
    setPositionGroup(value);
    setPage(1);
  };

  const handleTeamChange = (value) => {
    setTeam(value);
    setPage(1);
  };

  const clearUpcomingFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setPositionGroup("");
    setTeam("");
    setPage(1);
  };

  const hasUpcomingFilters = Boolean(
    searchInput.trim() || positionGroup || team
  );

  const upcomingColumns = [
    {
      key: "player_name",
      label: "Player",
      render: (r) => (
        <div className="flex items-center gap-2">
          <Link
            to={`/players/${encodeURIComponent(r.player_id)}`}
            className="font-semibold text-blue-700 hover:underline"
          >
            {r.player_name}
          </Link>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
            {r.position_group}
          </span>
        </div>
      ),
    },
    {
      key: "team",
      label: "Team",
      render: (r) => (
        <span className="font-medium text-slate-900">{r.team}</span>
      ),
    },
    {
      key: "matchup",
      label: "Next Matchup",
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900">
            {r.is_home ? `Home vs ${r.opponent_team}` : `Away @ ${r.opponent_team}`}
          </div>
          <div className="text-xs text-slate-500">
            {r.gameday || "Scheduled"} • {r.is_indoor ? "Indoor" : "Outdoor"}
          </div>
        </div>
      ),
    },
    {
      key: "target",
      label: "Stat Category",
      render: (r) => (
        <span className="text-slate-700">
          {TARGET_LABEL_MAP[r.target] || "Yards"}
        </span>
      ),
    },
    {
      key: "recent_form",
      label: (
        <span className="inline-flex items-center">
          Last 3 / 5 Games Avg
          <MetricTooltip
            label="Recent Form"
            text="Player's average yards across their last 3 and last 5 completed regular-season games with recorded stats."
          />
        </span>
      ),
      align: "right",
      render: (r) => (
        <div className="text-right">
          <div className="font-medium text-slate-900">
            {r.recent_3_avg !== null && r.recent_3_avg !== undefined
              ? `${Number(r.recent_3_avg).toFixed(1)}`
              : "—"}{" "}
            <span className="text-xs font-normal text-slate-400">/</span>{" "}
            {r.recent_5_avg !== null && r.recent_5_avg !== undefined
              ? `${Number(r.recent_5_avg).toFixed(1)} yds`
              : "—"}
          </div>
          <div className="text-[11px] text-slate-500">Last 3 / Last 5 games</div>
        </div>
      ),
    },
    {
      key: "opp_5_allowed_avg",
      label: (
        <span className="inline-flex items-center">
          Opponent Defense Avg
          <MetricTooltip
            label="Opponent 5-Game Allowed"
            text="Average passing, rushing, or receiving yards allowed by this opponent over their previous 5 completed games."
          />
        </span>
      ),
      align: "right",
      render: (r) => formatYards(r.opp_5_allowed_avg),
    },
    {
      key: "predicted_yards",
      label: (
        <span className="inline-flex items-center">
          Estimated Yards
          <MetricTooltip
            label="Estimated Yards"
            text="Model estimate based on historical player form, usage, opponent defense, and matchup context (2015–2026). Not a guaranteed outcome."
          />
        </span>
      ),
      align: "right",
      render: (r) => (
        <span className="inline-flex rounded-md bg-blue-50 px-2 py-0.5 font-bold text-blue-800">
          {formatYards(r.predicted_yards)}
        </span>
      ),
    },
    {
      key: "range",
      label: (
        <span className="inline-flex items-center">
          Expected Range
          <MetricTooltip
            label="Expected Range"
            text="Historical error band transferred from 2024–2025 Linear Regression evaluation residuals (clamped at 0 yards). Actual outcomes can fall outside this range."
          />
        </span>
      ),
      align: "right",
      render: (r) => (
        <span className="text-slate-700">
          {Number(r.range_low).toFixed(1)} – {Number(r.range_high).toFixed(1)} yds
        </span>
      ),
    },
  ];

  // Historical Evaluation derived data
  const activeTarget = overview?.targets?.[target];
  const modelsMap = activeTarget?.models || {};
  const targetFriendlyLabel = TARGET_LABEL_MAP[target] || "Yardage";

  const modelRows = [
    {
      key: "baseline_rolling_3",
      name: "Simple Baseline (Prior 3-Game Mean)",
      data: modelsMap.baseline_rolling_3,
    },
    {
      key: "linear_regression",
      name: "Linear Regression (Production Model)",
      data: modelsMap.linear_regression,
    },
    {
      key: "random_forest",
      name: "Random Forest Regressor",
      data: modelsMap.random_forest,
    },
  ].filter((m) => m.data);

  const maeChartData = modelRows.map((m) => ({
    name:
      m.key === "baseline_rolling_3"
        ? "Baseline (3G)"
        : m.key === "linear_regression"
        ? "Linear Reg"
        : "Random Forest",
    mae: m.data.mae,
    rmse: m.data.rmse,
  }));

  const modelColumns = [
    { key: "name", label: "Model" },
    {
      key: "mae",
      label: (
        <span className="inline-flex items-center">
          Mean Absolute Error (MAE)
          <MetricTooltip
            label="Mean Absolute Error"
            text="Average difference in yards between the model's estimate and the actual result. Lower MAE means closer estimates on average."
          />
        </span>
      ),
      align: "right",
      render: (r) => `${r.data.mae} yds`,
    },
    {
      key: "rmse",
      label: (
        <span className="inline-flex items-center">
          Root Mean Squared Error (RMSE)
          <MetricTooltip
            label="Root Mean Squared Error"
            text="Measures average prediction miss while giving extra weight to big surprises. Helpful for seeing how often large misses happen."
          />
        </span>
      ),
      align: "right",
      render: (r) => `${r.data.rmse} yds`,
    },
    {
      key: "r2",
      label: (
        <span className="inline-flex items-center">
          Variance Explained (R²)
          <MetricTooltip
            label="R-Squared"
            text="Shows how much of the week-to-week ups and downs in player yards the model explains (from 0 to 1). Useful for comparing models, not an accuracy percentage."
          />
        </span>
      ),
      align: "right",
      render: (r) => r.data.r2.toFixed(4),
    },
    {
      key: "interval",
      label: "Historical 10th–90th Error Band",
      align: "right",
      render: (r) => `${r.data.residual_p10} to +${r.data.residual_p90} yds`,
    },
    {
      key: "baseline_note",
      label: "Comparison vs. Simple Baseline",
      render: (r) => r.data.baseline_note || "Reference baseline",
    },
  ];

  const readableImportances = (activeTarget?.feature_importances || [])
    .slice(0, 7)
    .map((item) => ({
      ...item,
      label: FEATURE_LABELS[item.feature] || item.feature,
    }));

  const predictionColumns = [
    {
      key: "player_name",
      label: "Player",
      render: (r) => r.player_name || r.player_id,
    },
    { key: "season", label: "Season" },
    { key: "week", label: "Wk" },
    {
      key: "matchup",
      label: "Matchup",
      render: (r) => `${r.team} vs ${r.opponent_team}`,
    },
    { key: "actual_yards", label: "Actual Yds", align: "right" },
    { key: "baseline_pred", label: "Baseline", align: "right" },
    { key: "linear_regression_pred", label: "Linear Reg", align: "right" },
    { key: "random_forest_pred", label: "Random Forest", align: "right" },
    {
      key: "uncertainty",
      label: "Historical Error Band (RF)",
      align: "right",
      render: (r) =>
        `${Math.max(0, Number(r.rf_interval_low))} to ${r.rf_interval_high}`,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header & Tab Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Performance Predictions & Match Estimator
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Estimated player yardage for upcoming regular-season matchups alongside transparent historical model accuracy.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Prediction views"
          className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "upcoming"}
            onClick={() => setActiveTab("upcoming")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === "upcoming"
                ? "bg-blue-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Upcoming Match Estimator
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "methodology"}
            onClick={() => setActiveTab("methodology")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              activeTab === "methodology"
                ? "bg-blue-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            <BrainCircuit className="h-4 w-4" />
            Model Accuracy & Methodology
          </button>
        </div>
      </div>

      {/* TAB 1: UPCOMING MATCH ESTIMATOR (DEFAULT) */}
      {activeTab === "upcoming" && (
        <div className="space-y-5">
          {/* Disclaimer Banner */}
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-semibold">
                Educational Estimates Only — Not Guaranteed Outcomes
              </p>
              <p>
                These estimates are generated from historical regular-season performance (2015–2026) for active-roster players with at least 5 prior qualifying games. They <strong>do not account for confirmed game-day inactive lists, late injury reports, depth-chart changes, or weather shifts</strong>. Expected ranges show historical error bands (clamped at 0 yards) and are not guaranteed results.
              </p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="ml-upcoming-search"
                name="mlUpcomingSearch"
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search player name (e.g., Goff, Cook, Chase)..."
                aria-label="Search upcoming player predictions"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                id="ml-upcoming-position"
                name="mlUpcomingPosition"
                value={positionGroup}
                onChange={(e) => handlePositionChange(e.target.value)}
                aria-label="Filter by player position"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {UPCOMING_POSITIONS.map((opt) => (
                  <option key={opt.value || "all"} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <select
                id="ml-upcoming-team"
                name="mlUpcomingTeam"
                value={team}
                onChange={(e) => handleTeamChange(e.target.value)}
                aria-label="Filter by NFL team"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">All Teams</option>
                {teams.map((t) => (
                  <option key={t.team_abbr} value={t.team_abbr}>
                    {t.team_name}
                  </option>
                ))}
              </select>

              {hasUpcomingFilters && (
                <button
                  type="button"
                  onClick={clearUpcomingFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                  Clear
                </button>
              )}
            </div>
          </div>

          {upcomingLoading && (
            <LoadingState message="Loading upcoming match performance estimates..." />
          )}

          {!upcomingLoading && upcomingError && (
            <ErrorState
              title="Could not load upcoming match estimates"
              message={upcomingError}
              onRetry={loadUpcoming}
            />
          )}

          {!upcomingLoading && !upcomingError && upcomingData && (
            <>
              {/* Summary Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  title="Upcoming Match Week"
                  value={
                    upcomingData.season && upcomingData.week
                      ? `Week ${upcomingData.week} (${upcomingData.season})`
                      : "No Upcoming Week"
                  }
                  subtitle="Next regular-season slate (bye teams excluded)"
                  icon={Calendar}
                />
                <StatCard
                  title="Eligible Players Shown"
                  value={upcomingData.total.toLocaleString()}
                  subtitle="Active roster players with 5+ prior qualifying games"
                  icon={Sparkles}
                />
                <StatCard
                  title="Position Focus"
                  value={
                    positionGroup
                      ? `${positionGroup} — ${
                          positionGroup === "QB"
                            ? "Passing"
                            : positionGroup === "RB"
                            ? "Rushing"
                            : "Receiving"
                        }`
                      : "All Offensive Positions"
                  }
                  subtitle="Linear Regression estimates"
                  icon={BrainCircuit}
                />
                <StatCard
                  title="Last Updated"
                  value={formatTimestamp(upcomingData.updated_at)}
                  subtitle="Latest synced prediction run"
                  icon={Clock}
                />
              </div>

              {/* Predictions Table */}
              {upcomingData.items.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Showing {(upcomingData.page - 1) * upcomingData.page_size + 1}–
                      {Math.min(
                        upcomingData.page * upcomingData.page_size,
                        upcomingData.total
                      )}{" "}
                      of {upcomingData.total} matching player estimates
                    </span>
                    <span>
                      Click any player name to open their full career & game log profile
                    </span>
                  </div>
                  <DataTable
                    columns={upcomingColumns}
                    rows={upcomingData.items}
                    rowKey={(r) => `${r.player_id}-${r.target}-${r.season}-${r.week}`}
                    page={upcomingData.page}
                    totalPages={upcomingData.total_pages}
                    onPageChange={setPage}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <EmptyState
                    title="No upcoming player estimates match your filters"
                    description={
                      hasUpcomingFilters
                        ? "Try clearing your search or choosing a different position or team."
                        : "Upcoming estimates have not been synced yet or no eligible upcoming games are scheduled."
                    }
                  />
                  {hasUpcomingFilters && (
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={clearUpcomingFilters}
                        className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-800"
                      >
                        Reset Filters
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Plain-English Explanation of How Estimates Are Calculated */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center gap-2 text-slate-900">
              <Info className="h-4 w-4 text-blue-700" />
              <h3 className="text-sm font-semibold">
                How Estimates Are Calculated
              </h3>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-4 text-xs leading-relaxed text-slate-600 md:grid-cols-3">
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="font-semibold text-slate-800">
                  1. Player Performance History
                </p>
                <p className="mt-1">
                  Uses the player&apos;s prior 3-game and 5-game yardage averages, recent workload (pass attempts, carries, or targets), recent touchdowns, and season-to-date yardage average.
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="font-semibold text-slate-800">
                  2. Opponent Defensive History
                </p>
                <p className="mt-1">
                  Looks at how many passing, rushing, or receiving yards the upcoming opponent&apos;s defense allowed on average over their previous 5 completed games.
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <p className="font-semibold text-slate-800">
                  3. Match Conditions &amp; Eligibility
                </p>
                <p className="mt-1">
                  Factors in home vs. away field, division rivalry, indoor vs. outdoor stadium, and season week. Only active-roster players with at least <strong>5 previous qualifying games</strong> facing an opponent with at least <strong>3 previous completed defensive games</strong> are included (bye teams excluded).
                </p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: MODEL ACCURACY & METHODOLOGY */}
      {activeTab === "methodology" && (
        <div className="space-y-6">
          {/* Methodology Filter Bar */}
          <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Historical Holdout Evaluation (2024–2025)
              </h3>
              <p className="text-xs text-slate-600">
                Models trained chronologically on 2015–2023 regular-season games and tested out-of-sample on 2024–2025.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                id="ml-eval-target"
                name="mlEvalTarget"
                value={target}
                aria-label="Select prediction target"
                onChange={(e) => setTarget(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                {TARGETS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>

              <select
                id="ml-eval-season"
                name="mlEvalSeason"
                value={season}
                aria-label="Filter test season"
                onChange={(e) => setSeason(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="">All Test Seasons</option>
                <option value="2025">2025 Season</option>
                <option value="2024">2024 Season</option>
              </select>
            </div>
          </div>

          {/* Plain-English Guide to Metrics */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Mean Absolute Error (MAE)
              </p>
              <p className="mt-1 text-sm text-slate-700">
                The average miss in yards between our estimate and what actually happened. For example, an MAE of 21 yards means estimates are off by about 21 yards on average. Lower is better.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Root Mean Squared Error (RMSE)
              </p>
              <p className="mt-1 text-sm text-slate-700">
                Similar to MAE, but gives extra weight to large misses (like surprise breakout games or early injuries). Comparing RMSE to MAE shows how often big surprises occur. Lower is better.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Variance Explained (R²)
              </p>
              <p className="mt-1 text-sm text-slate-700">
                Measures how much of the week-to-week ups and downs in player yardage our pre-game features explain (from 0 to 1, not an accuracy percentage). NFL games are naturally unpredictable, so moderate R² values are expected.
              </p>
            </div>
          </div>

          {evalLoading && (
            <LoadingState message="Loading historical model evaluation..." />
          )}

          {!evalLoading && evalError && (
            <ErrorState
              title="Could not load model accuracy data"
              message={evalError}
              onRetry={loadEvaluation}
            />
          )}

          {!evalLoading && !evalError && activeTarget && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  title="Past Games Studied"
                  value={activeTarget.train_rows.toLocaleString()}
                  subtitle={formatReadableText(activeTarget.population_description)}
                  icon={BrainCircuit}
                />
                <StatCard
                  title="Test Games Verified"
                  value={activeTarget.test_rows.toLocaleString()}
                  subtitle="Out-of-sample 2024–2025 games"
                />
                <StatCard
                  title="Linear Model Avg Error"
                  value={`${modelsMap.linear_regression?.mae ?? "—"} yds`}
                  subtitle={`Variance Explained (R²) = ${
                    modelsMap.linear_regression?.r2 ?? "—"
                  }`}
                  tooltip="Linear Regression achieved equal or slightly lower error than Random Forest on 2024–2025 test games and is used for upcoming match estimates."
                />
                <StatCard
                  title="Simple 3-Game Avg Error"
                  value={`${modelsMap.baseline_rolling_3?.mae ?? "—"} yds`}
                  subtitle="Prior 3-game average"
                  tooltip="Comparing against a simple 3-game average shows how much improvement Machine Learning adds."
                />
              </div>

              {/* Model Comparison Table */}
              <div className="space-y-2">
                <h3 className="text-base font-semibold text-slate-900">
                  Chronological Holdout Model Comparison — {targetFriendlyLabel}
                </h3>
                <DataTable
                  columns={modelColumns}
                  rows={modelRows}
                  rowKey={(r) => r.key}
                />
              </div>

              {/* Charts */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <ChartCard
                  title="Model Error Comparison (MAE)"
                  subtitle="Lower MAE indicates closer average yardage estimates"
                  unit="Yards"
                  takeaway={
                    modelsMap.linear_regression && modelsMap.baseline_rolling_3
                      ? `Linear Regression averaged ${modelsMap.linear_regression.mae} yds error vs. ${modelsMap.baseline_rolling_3.mae} yds for the simple 3-game average.`
                      : undefined
                  }
                >
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={maeChartData}
                        margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
                        <YAxis stroke="#64748B" fontSize={12} />
                        <Tooltip formatter={(val) => [`${val} yds`, "Average Error (MAE)"]} />
                        <Bar
                          dataKey="mae"
                          name="MAE (yards)"
                          fill="#1E3A8A"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>

                <ChartCard
                  title="Key Pre-Game Factors (Feature Importance)"
                  subtitle="Relative contribution of pre-game inputs (no current-game leakage)"
                  unit="Importance"
                  takeaway={
                    readableImportances.length > 0
                      ? `Strongest pre-game factor: ${readableImportances[0].label}.`
                      : undefined
                  }
                >
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={readableImportances}
                        layout="vertical"
                        margin={{ top: 5, right: 20, left: 40, bottom: 5 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis type="number" stroke="#64748B" fontSize={11} />
                        <YAxis
                          type="category"
                          dataKey="label"
                          stroke="#64748B"
                          fontSize={11}
                          width={185}
                        />
                        <Tooltip />
                        <Bar
                          dataKey="importance"
                          name="Importance"
                          fill="#0284C7"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              </div>

              {/* Scatter Plot of Holdout Predictions */}
              {predictions?.items?.length > 0 ? (
                <ChartCard
                  title="Holdout Actual vs. Random Forest Predicted Yards"
                  subtitle={`Sampled ${predictions.items.length} holdout games (${
                    season || "2024–2025"
                  })`}
                  unit="Yards"
                >
                  <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart
                        margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis
                          type="number"
                          dataKey="actual_yards"
                          name="Actual Yards"
                          unit=" yds"
                          domain={[0, (dataMax) => Math.ceil((dataMax + 10) / 10) * 10]}
                          allowDataOverflow
                          stroke="#64748B"
                          fontSize={12}
                        />
                        <YAxis
                          type="number"
                          dataKey="random_forest_pred"
                          name="RF Predicted"
                          unit=" yds"
                          domain={[0, "auto"]}
                          stroke="#64748B"
                          fontSize={12}
                        />
                        <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                        <Scatter
                          name="Holdout Game"
                          data={predictions.items}
                          fill="#1D4ED8"
                          fillOpacity={0.65}
                        />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              ) : (
                <EmptyState title="No holdout sample predictions available for this filter" />
              )}

              {/* Holdout Predictions Table */}
              {predictions?.items?.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    Sample Holdout Predictions ({predictions.items.length} shown)
                  </h3>
                  <DataTable
                    columns={predictionColumns}
                    rows={predictions.items}
                    rowKey={(r) => `${r.player_id}-${r.season}-${r.week}`}
                  />
                </div>
              )}

              {/* Limitations List */}
              {overview?.limitations?.length > 0 && (
                <section className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-xs text-slate-700">
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <Info className="h-4 w-4 text-blue-700" />
                    Documented Model Limitations
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {overview.limitations.map((lim, idx) => (
                      <li key={idx}>{formatReadableText(lim)}</li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
