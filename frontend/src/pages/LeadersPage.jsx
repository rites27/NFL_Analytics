import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fetchLeaders, fetchSeasons } from "../services/api";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable } from "../components/ui/DataTable";
import { MetricTooltip } from "../components/ui/MetricTooltip";
import { ErrorState, LoadingState } from "../components/ui/StateViews";

const CATEGORIES = [
  { value: "passing_yards", label: "Passing Yards", unit: "Yards" },
  { value: "passing_tds", label: "Passing Touchdowns", unit: "TDs" },
  { value: "rushing_yards", label: "Rushing Yards", unit: "Yards" },
  { value: "rushing_tds", label: "Rushing Touchdowns", unit: "TDs" },
  { value: "receiving_yards", label: "Receiving Yards", unit: "Yards" },
  { value: "receiving_tds", label: "Receiving Touchdowns", unit: "TDs" },
  { value: "receptions", label: "Receptions", unit: "Catches" },
  { value: "def_sacks", label: "Defensive Sacks", unit: "Sacks" },
  { value: "def_interceptions", label: "Defensive Interceptions", unit: "INTs" },
  { value: "def_tackles_solo", label: "Solo Tackles", unit: "Tackles" },
  { value: "fg_made", label: "Field Goals Made", unit: "FGs" },
];

const SEASONS = Array.from({ length: 12 }, (_, idx) => 2026 - idx);
const POSITION_OPTIONS = [
  { value: "QB", label: "Quarterback" },
  { value: "RB", label: "Running Back" },
  { value: "WR", label: "Wide Receiver" },
  { value: "TE", label: "Tight End" },
  { value: "OL", label: "Offensive Line" },
  { value: "DL", label: "Defensive Line" },
  { value: "LB", label: "Linebacker" },
  { value: "DB", label: "Defensive Back" },
  { value: "SPEC", label: "Special Teams" },
];

export function LeadersPage() {
  const [category, setCategory] = useState("passing_yards");
  const [availableSeasons, setAvailableSeasons] = useState(SEASONS);
  const [season, setSeason] = useState(null);
  const [seasonType, setSeasonType] = useState("REG");
  const [positionGroup, setPositionGroup] = useState("");
  const [minGames, setMinGames] = useState(5);
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const activeCategory =
    CATEGORIES.find((c) => c.value === category) || CATEGORIES[0];

  useEffect(() => {
    let active = true;
    fetchSeasons()
      .then((res) => {
        if (!active) return;
        const years = (res?.items || [])
          .map((item) => item.season)
          .sort((a, b) => b - a);
        if (years.length > 0) {
          setAvailableSeasons(years);
          setSeason(String(years[0]));
        } else {
          setSeason(String(SEASONS[0]));
        }
      })
      .catch(() => {
        if (active) {
          setSeason(String(SEASONS[0]));
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const loadLeaders = useCallback(async () => {
    if (season === null) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchLeaders({
        category,
        season: season ? Number(season) : undefined,
        seasonType,
        minGames,
        positionGroup: positionGroup || undefined,
        page,
        pageSize: 10,
      });
      setData(res);
    } catch (err) {
      setError(err.message || "Failed to load statistical leaders.");
    } finally {
      setLoading(false);
    }
  }, [category, season, seasonType, minGames, positionGroup, page]);

  useEffect(() => {
    loadLeaders();
  }, [loadLeaders]);

  const columns = [
    { key: "rank", label: "Rank" },
    {
      key: "display_name",
      label: "Player",
      render: (r) => (
        <Link
          to={`/players/${encodeURIComponent(r.player_id)}`}
          className="flex items-center gap-2.5 font-medium text-blue-800 hover:underline"
        >
          {r.headshot ? (
            <img
              src={r.headshot}
              alt={r.display_name}
              className="h-7 w-7 rounded-full border border-slate-200 bg-slate-100 object-cover"
            />
          ) : (
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-[10px] font-bold text-blue-800">
              {r.team}
            </span>
          )}
          <span>{r.display_name}</span>
        </Link>
      ),
    },
    { key: "position", label: "Position", render: (r) => r.position || r.position_group || "—" },
    { key: "team", label: "Team" },
    {
      key: "games_with_stats",
      label: "Games with Recorded Stats",
      align: "right",
    },
    {
      key: "stat_value",
      label: activeCategory.label,
      align: "right",
      render: (r) => (
        <span className="font-bold text-blue-900">
          {Number(r.stat_value).toLocaleString()}
        </span>
      ),
    },
    { key: "total_tds", label: "Total Touchdowns (TD)", align: "right" },
  ];

  const topChartData = (data?.items || []).slice(0, 10).map((item) => ({
    name: item.display_name,
    stat_value: item.stat_value,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Statistical Leaders
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Explore passing, rushing, receiving, defensive, and kicking leaders across single seasons or 2015–2026 career totals.
        </p>
      </div>

      {/* Supported Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          <span>Category</span>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          <span>Season</span>
          <select
            value={season ?? ""}
            onChange={(e) => {
              setSeason(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="">Career (All Seasons)</option>
            {availableSeasons.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          <span>Phase</span>
          <select
            value={seasonType}
            onChange={(e) => {
              setSeasonType(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="REG">Regular Season</option>
            <option value="POST">Postseason</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          <span>Position Group</span>
          <select
            value={positionGroup}
            onChange={(e) => {
              setPositionGroup(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="">All Positions</option>
            {POSITION_OPTIONS.map((pg) => (
              <option key={pg.value} value={pg.value}>
                {pg.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          <span className="flex items-center">
            Minimum Games: {minGames}
            <MetricTooltip
              label="Minimum Games"
              text="Shows only players who played at least this many games with official recorded stats, so one-game appearances do not skew the leaderboard."
            />
          </span>
          <input
            type="range"
            min={1}
            max={17}
            value={minGames}
            onChange={(e) => {
              setMinGames(Number(e.target.value));
              setPage(1);
            }}
            className="mt-2 accent-blue-700"
          />
        </label>
      </div>

      {loading && <LoadingState message="Loading statistical leaders..." />}

      {!loading && error && (
        <ErrorState
          title="Could not load statistical leaders"
          message={error}
          onRetry={loadLeaders}
        />
      )}

      {!loading && !error && data && (
        <>
          {topChartData.length > 0 && (
            <ChartCard
              title={`Top ${topChartData.length} — ${activeCategory.label}`}
              subtitle={`${season || "2015–2026 Career"} · ${
                seasonType === "REG" ? "Regular Season" : "Postseason"
              } · Min ${minGames} games with recorded stats`}
              unit={activeCategory.unit}
              takeaway={`Leader: ${data.items[0].display_name || data.items[0].player_name} (${data.items[0].team}) with ${Number(
                data.items[0].stat_value
              ).toLocaleString()} ${activeCategory.unit.toLowerCase()} across ${
                data.items[0].games_with_stats
              } games with recorded stats.`}
            >
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topChartData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 30 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="name"
                      stroke="#64748B"
                      fontSize={11}
                      angle={-20}
                      textAnchor="end"
                      interval={0}
                      height={55}
                    />
                    <YAxis stroke="#64748B" fontSize={12} />
                    <Tooltip
                      formatter={(val) => [
                        `${Number(val).toLocaleString()} ${activeCategory.unit.toLowerCase()}`,
                        activeCategory.label,
                      ]}
                    />
                    <Bar
                      dataKey="stat_value"
                      name={activeCategory.label}
                      fill="#1D4ED8"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          )}

          <DataTable
            columns={columns}
            rows={data.items}
            rowKey={(r) => `${r.rank}-${r.player_id}`}
            emptyTitle="No qualifying leaders found"
            emptyDescription="Try lowering Minimum Games or clearing the Position Group filter."
            page={data.page}
            totalPages={data.total_pages}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
