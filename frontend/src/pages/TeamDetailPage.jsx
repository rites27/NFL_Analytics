import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Shield, Trophy } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { fetchSeasons, fetchTeamSeasonAnalytics } from "../services/api";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable } from "../components/ui/DataTable";
import { FilterBar } from "../components/ui/FilterBar";
import { StatCard } from "../components/ui/StatCard";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateViews";

const STATUS_LABELS = {
  ACT: "Active",
  INA: "Inactive",
  DEV: "Practice Squad",
  RES: "Reserve",
  CUT: "Waived / Cut",
};

const PHASE_OPTIONS = [
  { value: "REG", label: "Regular Season" },
  { value: "POST", label: "Postseason" },
  { value: "ALL", label: "All Games" },
];

export function TeamDetailPage() {
  const { teamAbbr } = useParams();
  const [season, setSeason] = useState(null);
  const [seasonType, setSeasonType] = useState("REG");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    fetchSeasons()
      .then((res) => {
        if (!active) return;
        const years = (res?.items || [])
          .map((item) => item.season)
          .sort((a, b) => b - a);
        setSeason(years.length > 0 ? years[0] : 2026);
      })
      .catch(() => {
        if (active) setSeason(2026);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadTeam = useCallback(async () => {
    if (season === null) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTeamSeasonAnalytics(teamAbbr, season, { seasonType });
      setData(res);
    } catch (err) {
      setData(null);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [teamAbbr, season, seasonType]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  const isNoPostseasonEmpty =
    error && error.status === 404 && seasonType === "POST";

  const gameColumns = [
    { key: "week", label: "Wk" },
    {
      key: "game_type",
      label: "Phase",
      render: (r) =>
        r.game_type === "REG"
          ? "Regular Season"
          : r.game_type === "POST"
          ? "Postseason"
          : r.game_type || "—",
    },
    { key: "gameday", label: "Date" },
    {
      key: "opponent_team",
      label: "Opponent",
      render: (r) => `${r.is_home ? "vs" : "@"} ${r.opponent_team}`,
    },
    {
      key: "score",
      label: "Score",
      render: (r) =>
        r.team_score !== null && r.opponent_score !== null
          ? `${r.team_score}–${r.opponent_score}`
          : "—",
    },
    {
      key: "result_label",
      label: "Result",
      render: (r) => {
        if (!r.result_label) return "—";
        const cls =
          r.result_label === "W"
            ? "bg-emerald-50 text-emerald-700"
            : r.result_label === "L"
              ? "bg-red-50 text-red-700"
              : "bg-amber-50 text-amber-700";
        return (
          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${cls}`}>
            {r.result_label}
          </span>
        );
      },
    },
  ];

  const rosterColumns = [
    {
      key: "full_name",
      label: "Player",
      render: (r) => (
        <Link
          to={`/players/${encodeURIComponent(r.gsis_id)}`}
          className="font-medium text-blue-800 hover:underline"
        >
          {r.full_name || r.gsis_id}
        </Link>
      ),
    },
    { key: "position", label: "Pos", render: (r) => r.position || "—" },
    {
      key: "jersey_number",
      label: "#",
      render: (r) => (r.jersey_number ? `#${r.jersey_number}` : "—"),
    },
    {
      key: "status",
      label: "Status",
      render: (r) => STATUS_LABELS[r.status] || r.status || "—",
    },
    {
      key: "years_exp",
      label: "Exp (yrs)",
      align: "right",
      render: (r) => (r.years_exp !== null ? r.years_exp : "—"),
    },
  ];

  const donutData = data
    ? [
      { name: "Wins", value: data.record.wins, color: "#1D4ED8" },
      { name: "Losses", value: data.record.losses, color: "#94A3B8" },
      ...(data.record.ties > 0
        ? [{ name: "Ties", value: data.record.ties, color: "#D97706" }]
        : []),
    ]
    : [];

  return (
    <div className="space-y-6">
      <Link
        to="/teams"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Teams
      </Link>

      {/* Filters always stay visible so user can switch season/phase cleanly */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            {data ? data.team.team_name : teamAbbr?.toUpperCase()} — {season} Analytics
          </h2>
          {data && (
            <p className="mt-1 text-sm text-slate-600">
              {data.team.team_conf} · {data.team.team_division}
            </p>
          )}
        </div>
        <FilterBar
          season={season}
          onSeasonChange={setSeason}
          seasonType={seasonType}
          onSeasonTypeChange={setSeasonType}
          seasonTypes={PHASE_OPTIONS}
        />
      </div>

      {loading && <LoadingState message="Loading team season analytics..." />}

      {!loading && isNoPostseasonEmpty && (
        <EmptyState
          title={`No post season games for ${teamAbbr?.toUpperCase()} in ${season}`}
          description="This team did not play in the post season for the selected season. Switch Phase to Regular Season or choose another season."
        />
      )}

      {!loading && error && !isNoPostseasonEmpty && (
        <ErrorState
          title={error.status === 404 ? "Team or Season Not Found" : "Could not load team"}
          message={error.message}
          onRetry={error.status === 404 ? undefined : loadTeam}
        />
      )}

      {!loading && !error && data && (
        <>
          {/* Team Brand Banner */}
          <section
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs"
          >
            <div
              className="h-2.5 w-full"
              style={{ backgroundColor: data.team.team_color || "#1E3A8A" }}
            />
            <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="flex items-center gap-4">
                {data.team.team_logo_espn && (
                  <img
                    src={data.team.team_logo_espn}
                    alt={data.team.team_name}
                    className="h-14 w-14 object-contain"
                  />
                )}
                <div>
                  <p className="text-lg font-bold text-slate-900">
                    {data.team.team_name}
                  </p>
                  <p className="text-xs text-slate-500">
                    Home: {data.record.home_wins}-{data.record.home_losses}
                    {data.record.home_ties > 0 ? `-${data.record.home_ties}` : ""} · Away:{" "}
                    {data.record.away_wins}-{data.record.away_losses}
                    {data.record.away_ties > 0 ? `-${data.record.away_ties}` : ""}
                  </p>
                </div>
              </div>
              {data.team.team_wordmark && (
                <img
                  src={data.team.team_wordmark}
                  alt={data.team.team_nick}
                  className="h-8 object-contain"
                />
              )}
            </div>
          </section>

          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Record (Wins-Losses-Ties)"
              value={`${data.record.wins}-${data.record.losses}-${data.record.ties}`}
              subtitle={`Win Percentage: ${(data.record.win_pct * 100).toFixed(1)}% (${data.record.games_played} games)`}
              icon={Trophy}
              tooltip="Official NFL Win Percentage (Win %) counting ties as half a win (0.5)."
            />
            <StatCard
              title="Points For / Against"
              value={`${data.record.points_for} / ${data.record.points_against}`}
              subtitle={`Point Differential: ${data.record.point_diff >= 0 ? "+" : ""}${data.record.point_diff}`}
              tooltip="Points For (PF) is total points scored by this team; Points Against (PA) is total points allowed. Point Differential (Diff) shows how much they outscored or trailed opponents overall."
            />
            <StatCard
              title="Total Offense"
              value={`${(data.offense.passing_yards + data.offense.rushing_yards).toLocaleString()} yds`}
              subtitle={`Pass: ${data.offense.passing_yards.toLocaleString()} (${data.offense.passing_tds} Touchdowns) · Rush: ${data.offense.rushing_yards.toLocaleString()} (${data.offense.rushing_tds} Touchdowns)`}
            />
            <StatCard
              title="Defense & Discipline"
              value={`${data.defense_and_discipline.def_sacks} sacks`}
              subtitle={`${data.defense_and_discipline.def_interceptions} Interceptions (INT) · ${data.defense_and_discipline.penalties} penalties (${data.defense_and_discipline.penalty_yards} yds)`}
              icon={Shield}
            />
          </div>

          {/* Donut + Game Log */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <ChartCard
              title="Win / Loss / Tie Split"
              subtitle={`${season} ${
                seasonType === "REG"
                  ? "Regular Season"
                  : seasonType === "POST"
                  ? "Postseason"
                  : "All Games"
              }`}
              unit="Games"
              takeaway={`${data.team.team_name} finished ${data.record.wins}-${data.record.losses}${
                data.record.ties > 0 ? `-${data.record.ties}` : ""
              } (${(data.record.win_pct * 100).toFixed(1)}% win rate) with a ${
                data.record.point_diff >= 0 ? "+" : ""
              }${data.record.point_diff} point differential.`}
            >
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value, name) => [`${value} games`, name]} />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <div className="space-y-2 lg:col-span-2">
              <h3 className="text-base font-semibold text-slate-900">
                Schedule & Game Results
              </h3>
              <DataTable
                columns={gameColumns}
                rows={data.games}
                rowKey={(r) => r.game_id}
              />
            </div>
          </div>

          {/* Season Roster */}
          <div className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900">
              {season} Season Roster ({data.roster.length} players)
            </h3>
            <DataTable
              columns={rosterColumns}
              rows={data.roster}
              rowKey={(r) => `${r.gsis_id}-${r.position}-${r.jersey_number}`}
              emptyTitle="No roster entries found"
              emptyDescription="No season roster summary was recorded for this team and season."
            />
          </div>
        </>
      )}
    </div>
  );
}
