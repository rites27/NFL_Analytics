import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchSeasonStandings,
  fetchSeasons,
  fetchSuperBowls,
} from "../services/api";
import { ChartCard } from "../components/ui/ChartCard";
import { DataTable } from "../components/ui/DataTable";
import { MetricTooltip } from "../components/ui/MetricTooltip";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateViews";

const SEASONS = Array.from({ length: 12 }, (_, idx) => 2026 - idx);
const TABS = [
  { id: "standings", label: "Standings & Playoffs" },
  { id: "superbowls", label: "Super Bowl Champions" },
  { id: "overview", label: "Season Overview" },
];

export function SeasonsPage() {
  const [activeTab, setActiveTab] = useState("standings");
  const [availableSeasons, setAvailableSeasons] = useState(SEASONS);
  const [selectedSeason, setSelectedSeason] = useState(null);
  const [conferenceFilter, setConferenceFilter] = useState("");

  const [standingsData, setStandingsData] = useState(null);
  const [seasonsData, setSeasonsData] = useState(null);
  const [superBowlsData, setSuperBowlsData] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    fetchSeasons()
      .then((res) => {
        if (!active) return;
        setSeasonsData(res);
        const years = (res?.items || [])
          .map((item) => item.season)
          .sort((a, b) => b - a);
        if (years.length > 0) {
          setAvailableSeasons(years);
          setSelectedSeason(years[0]);
        } else {
          setSelectedSeason(SEASONS[0]);
        }
      })
      .catch(() => {
        if (active) {
          setSelectedSeason(SEASONS[0]);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const loadStandings = useCallback(async () => {
    if (selectedSeason === null) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSeasonStandings(selectedSeason);
      setStandingsData(res);
    } catch (err) {
      setError(err.message || "Failed to load season standings.");
    } finally {
      setLoading(false);
    }
  }, [selectedSeason]);

  const loadMeta = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [seaRes, sbRes] = await Promise.all([
        fetchSeasons(),
        fetchSuperBowls(),
      ]);
      setSeasonsData(seaRes);
      setSuperBowlsData(sbRes);
    } catch (err) {
      setError(err.message || "Failed to load seasons and Super Bowl data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "standings") {
      loadStandings();
    } else {
      loadMeta();
    }
  }, [activeTab, loadStandings, loadMeta]);

  const filteredStandings = useMemo(() => {
    if (!standingsData?.standings) return [];
    if (!conferenceFilter) return standingsData.standings;
    return standingsData.standings.filter(
      (row) => row.team_conf === conferenceFilter
    );
  }, [standingsData, conferenceFilter]);

  const standingsColumns = [
    {
      key: "team_name",
      label: "Team",
      render: (r) => (
        <Link
          to={`/teams/${encodeURIComponent(r.team_abbr)}`}
          className="flex items-center gap-2.5 font-medium text-blue-800 hover:underline"
        >
          {r.team_logo_espn && (
            <img
              src={r.team_logo_espn}
              alt={r.team_name}
              className="h-6 w-6 object-contain"
            />
          )}
          <span>{r.team_name}</span>
        </Link>
      ),
    },
    { key: "team_division", label: "Division" },
    {
      key: "record",
      label: (
        <span className="inline-flex items-center">
          W-L-T
          <MetricTooltip
            label="Wins-Losses-Ties"
            text="Wins (W), Losses (L), and Ties (T) show how many regular-season games the team won, lost, or finished tied."
          />
        </span>
      ),
      render: (r) => `${r.wins}-${r.losses}-${r.ties}`,
    },
    {
      key: "win_pct",
      label: (
        <span className="inline-flex items-center">
          Win %
          <MetricTooltip
            label="Win Percentage"
            text="Percentage of games won (a tie counts as half a win). Useful for comparing teams with different numbers of games."
          />
        </span>
      ),
      align: "right",
      render: (r) => `${(r.win_pct * 100).toFixed(1)}%`,
    },
    {
      key: "points_for",
      label: (
        <span className="inline-flex items-center">
          PF
          <MetricTooltip
            label="Points For"
            text="Total points scored by the team across the season. Higher Points For shows a stronger scoring offense."
          />
        </span>
      ),
      align: "right",
    },
    {
      key: "points_against",
      label: (
        <span className="inline-flex items-center">
          PA
          <MetricTooltip
            label="Points Against"
            text="Total points the team's defense allowed opponents to score. Lower Points Against shows a stronger defense."
          />
        </span>
      ),
      align: "right",
    },
    {
      key: "point_diff",
      label: (
        <span className="inline-flex items-center">
          Diff
          <MetricTooltip
            label="Point Differential"
            text="Points scored minus points allowed (PF minus PA). A positive number means the team outscored its opponents overall."
          />
        </span>
      ),
      align: "right",
      render: (r) => (r.point_diff >= 0 ? `+${r.point_diff}` : r.point_diff),
    },
  ];

  const playoffColumns = [
    {
      key: "game_type",
      label: "Round",
      render: (r) => {
        const roundMap = {
          WC: "Wild Card",
          DIV: "Divisional",
          CON: "Conference Championship",
          SB: "Super Bowl",
        };
        return roundMap[r.game_type] || r.game_type;
      },
    },
    { key: "week", label: "Wk" },
    { key: "gameday", label: "Date" },
    {
      key: "matchup",
      label: "Matchup",
      render: (r) => `${r.away_team} @ ${r.home_team}`,
    },
    {
      key: "score",
      label: "Score",
      render: (r) =>
        r.away_score !== null && r.home_score !== null
          ? `${r.away_score}–${r.home_score}`
          : "—",
    },
    {
      key: "winner_team",
      label: "Winner",
      render: (r) => (
        <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-800">
          {r.winner_team || "—"}
        </span>
      ),
    },
    { key: "stadium", label: "Stadium" },
  ];

  const seasonOverviewColumns = [
    { key: "season", label: "Season" },
    { key: "total_games", label: "Total Games", align: "right" },
    { key: "reg_games", label: "Regular Season (REG)", align: "right" },
    { key: "post_games", label: "Post Season (POST)", align: "right" },
    {
      key: "avg_total_points",
      label: "Avg Total Points",
      align: "right",
      render: (r) => (r.avg_total_points !== null ? r.avg_total_points : "—"),
    },
    {
      key: "super_bowl",
      label: "Super Bowl Champion",
      render: (r) =>
        r.super_bowl
          ? `${r.super_bowl.winner_name} (${r.super_bowl.winner_score}–${r.super_bowl.loser_score} vs ${r.super_bowl.loser_team})`
          : "—",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Seasons, Standings & Super Bowl Champions
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Explore regular-season standings, playoff brackets, and Super Bowl champions across 2015–2026.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                activeTab === tab.id
                  ? "bg-blue-700 text-white"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "standings" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <CalendarDays className="h-4 w-4 text-blue-700" />
            <span>Season</span>
            <select
              value={selectedSeason ?? ""}
              onChange={(e) => setSelectedSeason(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {availableSeasons.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <span>Conference</span>
            <select
              value={conferenceFilter}
              onChange={(e) => setConferenceFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="">All (AFC & NFC)</option>
              <option value="AFC">AFC</option>
              <option value="NFC">NFC</option>
            </select>
          </label>
        </div>
      )}

      {loading && <LoadingState message="Loading season records..." />}

      {!loading && error && (
        <ErrorState
          title="Could not load season data"
          message={error}
          onRetry={activeTab === "standings" ? loadStandings : loadMeta}
        />
      )}

      {!loading && !error && activeTab === "standings" && standingsData && (
        <div className="space-y-6">
          <div className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900">
              {standingsData.season} Regular Season Standings
            </h3>
            <DataTable
              columns={standingsColumns}
              rows={filteredStandings}
              rowKey={(r) => r.team_abbr}
            />
          </div>

          <div className="space-y-2">
            <h3 className="text-base font-semibold text-slate-900">
              {standingsData.season} Playoff Games ({standingsData.playoff_games.length})
            </h3>
            <DataTable
              columns={playoffColumns}
              rows={standingsData.playoff_games}
              rowKey={(r) => r.game_id}
              emptyTitle="No playoff games recorded"
              emptyDescription="No post season games were found for this season."
            />
          </div>
        </div>
      )}

      {!loading && !error && activeTab === "superbowls" && superBowlsData && (
        <div className="space-y-6">
          {superBowlsData.items.length === 0 ? (
            <EmptyState title="No Super Bowl records found" />
          ) : (
            <>
              <ChartCard
                title="Super Bowl Final Scores"
                subtitle="Winner vs. runner-up points by NFL season"
                unit="Points"
                takeaway={`Latest recorded Super Bowl (${superBowlsData.items[0].season}): ${superBowlsData.items[0].winner_name} ${superBowlsData.items[0].winner_score}–${superBowlsData.items[0].loser_score} ${superBowlsData.items[0].loser_name}.`}
              >
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={[...superBowlsData.items].reverse()}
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
                      <Tooltip formatter={(val, name) => [`${val} pts`, name]} />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar dataKey="winner_score" name="Winner Score" fill="#1E3A8A" />
                      <Bar dataKey="loser_score" name="Runner-Up Score" fill="#94A3B8" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {superBowlsData.items.map((sb) => (
                  <div
                    key={sb.game_id}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
                          <Trophy className="h-3 w-3" />
                          {sb.season} Season · {sb.gameday}
                        </span>
                        <h3 className="mt-2 text-lg font-bold text-slate-900">
                          <Link
                            to={`/teams/${encodeURIComponent(sb.winner_team)}`}
                            className="hover:text-blue-800 hover:underline"
                          >
                            {sb.winner_name}
                          </Link>{" "}
                          {sb.winner_score} – {sb.loser_score}{" "}
                          <Link
                            to={`/teams/${encodeURIComponent(sb.loser_team)}`}
                            className="hover:text-blue-800 hover:underline"
                          >
                            {sb.loser_name}
                          </Link>
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {sb.stadium} · Margin: +{sb.point_margin} pts
                        </p>
                      </div>
                      {sb.winner_logo && (
                        <Link
                          to={`/teams/${encodeURIComponent(sb.winner_team)}`}
                          title={`View ${sb.winner_name}`}
                        >
                          <img
                            src={sb.winner_logo}
                            alt={sb.winner_name}
                            className="h-11 w-11 shrink-0 object-contain"
                          />
                        </Link>
                      )}
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 sm:grid-cols-2">
                      <div>
                        <p className="font-semibold text-slate-800">
                          Winner (
                          <Link
                            to={`/teams/${encodeURIComponent(sb.winner_team)}`}
                            className="text-blue-700 hover:underline"
                          >
                            {sb.winner_team}
                          </Link>
                          )
                        </p>
                        <p>Quarterback (QB): {sb.winner_qb || "—"}</p>
                        <p>Coach: {sb.winner_coach}</p>
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">
                          Runner-Up (
                          <Link
                            to={`/teams/${encodeURIComponent(sb.loser_team)}`}
                            className="text-blue-700 hover:underline"
                          >
                            {sb.loser_team}
                          </Link>
                          )
                        </p>
                        <p>Quarterback (QB): {sb.loser_qb || "—"}</p>
                        <p>Coach: {sb.loser_coach}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {!loading && !error && activeTab === "overview" && seasonsData && (
        <DataTable
          columns={seasonOverviewColumns}
          rows={seasonsData.items}
          rowKey={(r) => r.season}
        />
      )}
    </div>
  );
}
