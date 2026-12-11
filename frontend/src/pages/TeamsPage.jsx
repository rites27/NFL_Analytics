import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchTeams } from "../services/api";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateViews";

export function TeamsPage() {
  const [conference, setConference] = useState("");
  const [activeOnly, setActiveOnly] = useState(true);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadTeams = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTeams({
        conference: conference || undefined,
        activeOnly,
      });
      if (res?.items) {
        const hasLA = res.items.some((t) => t.team_abbr === "LA");
        setData({
          ...res,
          items: res.items.filter((t) => !(t.team_abbr === "LAR" && hasLA)),
        });
      } else {
        setData(res);
      }
    } catch (err) {
      setError(err.message || "Failed to load NFL teams.");
    } finally {
      setLoading(false);
    }
  }, [conference, activeOnly]);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Team Explorer
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Browse NFL franchises and open any team for season records, offense/defense analytics, schedules, and rosters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
          <select
            id="teams-conference"
            name="teamsConference"
            value={conference}
            aria-label="Filter by conference"
            onChange={(e) => setConference(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
          >
            <option value="">All Conferences</option>
            <option value="AFC">AFC</option>
            <option value="NFC">NFC</option>
          </select>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              id="teams-active-only"
              name="teamsActiveOnly"
              type="checkbox"
              checked={activeOnly}
              onChange={(e) => setActiveOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
            />
            <span>Active NFL Teams Only</span>
          </label>
        </div>
      </div>

      {loading && <LoadingState message="Loading NFL teams..." />}

      {!loading && error && (
        <ErrorState
          title="Could not load teams"
          message={error}
          onRetry={loadTeams}
        />
      )}

      {!loading && !error && data && data.items.length === 0 && (
        <EmptyState
          title="No teams found"
          description="Try changing your conference filter."
        />
      )}

      {!loading && !error && data && data.items.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {data.items.map((team) => (
            <Link
              key={team.team_abbr}
              to={`/teams/${encodeURIComponent(team.team_abbr)}`}
              className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md"
            >
              <div
                className="h-2 w-full"
                style={{ backgroundColor: team.team_color || "#1E3A8A" }}
              />
              <div className="flex items-center gap-3.5 p-4">
                {team.team_logo_espn ? (
                  <img
                    src={team.team_logo_espn}
                    alt={team.team_name}
                    className="h-12 w-12 shrink-0 object-contain"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-700">
                    {team.team_abbr}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900 group-hover:text-blue-800">
                    {team.team_name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {team.team_conf} · {team.team_division}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
