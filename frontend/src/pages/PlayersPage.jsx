import React, { useCallback, useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { Link } from "react-router-dom";
import { fetchPlayers, fetchTeams } from "../services/api";
import { DataTable } from "../components/ui/DataTable";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateViews";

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
const SEASONS = Array.from({ length: 12 }, (_, idx) => 2026 - idx);

function formatPlayerStatus(status) {
  if (!status) return "—";
  const map = {
    ACT: "Active",
    INA: "Inactive",
    DEV: "Practice Squad",
    RES: "Reserve",
    CUT: "Waived / Cut",
  };
  return map[status] || status;
}

export function PlayersPage() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [positionGroup, setPositionGroup] = useState("");
  const [team, setTeam] = useState("");
  const [season, setSeason] = useState("");
  const [page, setPage] = useState(1);

  const [teams, setTeams] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Debounce search input by 300ms and reset to page 1 only when search changes.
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

  // Load team options once for the Team dropdown.
  useEffect(() => {
    let active = true;
    fetchTeams({ activeOnly: false })
      .then((res) => {
        if (active && res?.items) {
          const hasLA = res.items.some((t) => t.team_abbr === "LA");
          setTeams(
            res.items.filter((t) => !(t.team_abbr === "LAR" && hasLA))
          );
        }
      })
      .catch(() => {
        // Team dropdown stays minimal if teams request fails.
      });
    return () => {
      active = false;
    };
  }, []);

  const loadPlayers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPlayers({
        search: debouncedSearch || undefined,
        positionGroup: positionGroup || undefined,
        team: team || undefined,
        season: season ? Number(season) : undefined,
        page,
        pageSize: 10,
      });
      setData(res);
    } catch (err) {
      setError(err.message || "Failed to load players.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, positionGroup, team, season, page]);

  useEffect(() => {
    loadPlayers();
  }, [loadPlayers]);

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setPositionGroup("");
    setTeam("");
    setSeason("");
    setPage(1);
  };

  const hasFilters = Boolean(
    debouncedSearch || positionGroup || team || season
  );

  const columns = [
    {
      key: "display_name",
      label: "Player",
      render: (row) => (
        <Link
          to={`/players/${encodeURIComponent(row.gsis_id)}`}
          className="flex items-center gap-3 font-medium text-blue-800 hover:underline"
        >
          {row.headshot ? (
            <img
              src={row.headshot}
              alt={row.display_name}
              className="h-8 w-8 rounded-full border border-slate-200 bg-slate-100 object-cover"
            />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-800">
              {row.latest_team}
            </span>
          )}
          <span>{row.display_name}</span>
        </Link>
      ),
    },
    {
      key: "position",
      label: "Position",
      render: (row) => (
        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
          {row.position || row.position_group || "—"}
        </span>
      ),
    },
    { key: "latest_team", label: "Team" },
    {
      key: "jersey_number",
      label: "Jersey #",
      render: (row) => (row.jersey_number ? `#${row.jersey_number}` : "—"),
    },
    {
      key: "seasons",
      label: "Seasons",
      render: (row) => `${row.rookie_season}–${row.last_season}`,
    },
    {
      key: "status",
      label: "Status",
      render: (row) => formatPlayerStatus(row.status),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Player Explorer
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Search and filter NFL players across 2015–2026. Select a player to view career, season, and game-by-game statistics.
          </p>
        </div>
        {data && (
          <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600">
            {data.total.toLocaleString()} players found
          </span>
        )}
      </div>

      {/* Supported Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600 lg:col-span-2">
          <span>Search Player</span>
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
            <input
              id="players-search"
              name="playersSearch"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search player name (e.g., Mahomes)..."
              aria-label="Search player name"
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm font-normal text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>
        </label>

        <label className="flex flex-col gap-1 text-xs font-semibold text-slate-600">
          <span>Position</span>
          <select
            id="players-position"
            name="playersPosition"
            value={positionGroup}
            aria-label="Filter by position group"
            onChange={(e) => {
              setPositionGroup(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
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
          <span>Team</span>
          <select
            id="players-team"
            name="playersTeam"
            value={team}
            aria-label="Filter by team"
            onChange={(e) => {
              setTeam(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="">All Teams</option>
            {teams.map((t) => (
              <option key={t.team_abbr} value={t.team_abbr}>
                {t.team_abbr} — {t.team_name}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end gap-2">
          <label className="flex w-full flex-col gap-1 text-xs font-semibold text-slate-600">
            <span>Roster Season</span>
            <select
              id="players-season"
              name="playersSeason"
              value={season}
              aria-label="Filter by roster season"
              onChange={(e) => {
                setSeason(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              <option value="">All Seasons</option>
              {SEASONS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr} Roster
                </option>
              ))}
            </select>
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              title="Clear filters"
              aria-label="Clear filters"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {loading && <LoadingState message="Searching players..." />}

      {!loading && error && (
        <ErrorState
          title="Could not load players"
          message={error}
          onRetry={loadPlayers}
        />
      )}

      {!loading && !error && data && (
        data.items.length > 0 ? (
          <DataTable
            columns={columns}
            rows={data.items}
            rowKey={(row) => row.gsis_id}
            page={data.page}
            totalPages={data.total_pages}
            onPageChange={setPage}
          />
        ) : (
          <div className="space-y-3">
            <EmptyState
              title="No matching players found"
              description="Try clearing or broadening your search name, position, team, or season filter."
            />
            {hasFilters && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-800"
                >
                  Clear Filters
                </button>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}
