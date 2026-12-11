import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Info, Plus, Search, Trophy, X } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { comparePlayers, fetchPlayerProfile, fetchPlayers } from "../services/api";
import { ChartCard } from "../components/ui/ChartCard";
import { FilterBar } from "../components/ui/FilterBar";
import { EmptyState, ErrorState, LoadingState } from "../components/ui/StateViews";
import { getPositionRole } from "../utils/positionRoles";

const PLAYER_COLORS = ["#1E3A8A", "#0284C7", "#0D9488", "#D97706"];

const COMPARE_PHASE_OPTIONS = [
  { value: "REG", label: "Regular Season" },
  { value: "POST", label: "Postseason" },
  { value: "ALL", label: "All Games" },
];

function PlayerSearchSlot({
  slotLabel,
  color,
  selectedPlayer,
  onSelect,
  onClear,
  positionGroupFilter,
  excludeIds,
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (selectedPlayer) {
      setResults([]);
      return undefined;
    }
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetchPlayers({
          search: trimmed,
          positionGroup: positionGroupFilter || undefined,
          page: 1,
          pageSize: 8,
        });
        setResults(res?.items || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [query, positionGroupFilter, selectedPlayer]);

  if (selectedPlayer) {
    return (
      <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
        <div className="flex min-w-0 items-center gap-3">
          {selectedPlayer.headshot ? (
            <img
              src={selectedPlayer.headshot}
              alt={selectedPlayer.display_name}
              className="h-10 w-10 shrink-0 rounded-full border border-slate-200 bg-white object-cover"
            />
          ) : (
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              style={{ backgroundColor: color }}
            >
              {selectedPlayer.latest_team}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-800">
              {slotLabel}
            </p>
            <p className="truncate text-sm font-bold text-slate-900">
              {selectedPlayer.display_name}
            </p>
            <p className="text-xs text-slate-600">
              {selectedPlayer.position || "N/A"} · {selectedPlayer.latest_team} ·{" "}
              {selectedPlayer.rookie_season}–{selectedPlayer.last_season}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClear}
          aria-label={`Remove ${selectedPlayer.display_name}`}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {slotLabel}
        {positionGroupFilter ? ` — ${positionGroupFilter} Only` : ""}
      </p>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          id={`compare-search-${slotLabel.toLowerCase().replace(/\s+/g, "-")}`}
          name={`compareSearch${slotLabel.replace(/\s+/g, "")}`}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            positionGroupFilter
              ? `Search ${positionGroupFilter} player (min 2 letters)...`
              : "Search player name (min 2 letters)..."
          }
          aria-label={slotLabel}
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
      </div>

      {(searching || results.length > 0) && (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {searching && (
            <p className="px-4 py-2.5 text-xs text-slate-500">Searching...</p>
          )}
          {!searching &&
            results.map((p) => {
              const already = excludeIds.includes(p.gsis_id);
              return (
                <button
                  key={p.gsis_id}
                  type="button"
                  disabled={already}
                  onClick={() => {
                    onSelect(p);
                    setQuery("");
                    setResults([]);
                  }}
                  className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>
                    <span className="font-medium text-slate-900">
                      {p.display_name}
                    </span>{" "}
                    <span className="text-xs text-slate-500">
                      ({p.position || "N/A"} · {p.latest_team} · {p.rookie_season}–{p.last_season})
                    </span>
                  </span>
                  <Plus className="h-4 w-4 text-blue-700" />
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}

function getComparisonProfileConfig(players) {
  const groups = new Set(players.map((p) => p.position_group).filter(Boolean));
  const singleGroup = groups.size === 1 ? [...groups][0] : null;

  if (singleGroup === "QB") {
    return {
      modeLabel: "Quarterback (QB) Comparison",
      barKeys: [
        { key: "passing_yards_pg", label: "Passing Yards/Game", color: "#1E3A8A" },
        { key: "rushing_yards_pg", label: "Rushing Yards/Game", color: "#0284C7" },
      ],
      metrics: [
        { label: "Games with Recorded Stats", getVal: (p) => p.games_with_stats, higherIsBetter: true },
        { label: "Passing Yards (Total)", getVal: (p) => p.totals.passing_yards, higherIsBetter: true },
        { label: "Passing Yards / Game", getVal: (p) => p.per_game_with_stats?.passing_yards_pg ?? null, higherIsBetter: true },
        {
          label: "Completion %",
          getVal: (p) =>
            p.totals.attempts > 0
              ? Number(((p.totals.completions / p.totals.attempts) * 100).toFixed(1))
              : null,
          format: (p) =>
            p.totals.attempts > 0
              ? `${((p.totals.completions / p.totals.attempts) * 100).toFixed(1)}% (${p.totals.completions}/${p.totals.attempts})`
              : "—",
          higherIsBetter: true,
        },
        { label: "Passing Touchdowns", getVal: (p) => p.totals.passing_tds, higherIsBetter: true },
        { label: "Interceptions", getVal: (p) => p.totals.passing_interceptions, higherIsBetter: false },
        { label: "Yards per Attempt", getVal: (p) => p.per_game_with_stats?.yards_per_attempt ?? null, higherIsBetter: true },
        { label: "Rushing Yards (Total)", getVal: (p) => p.totals.rushing_yards, higherIsBetter: true },
      ],
      radarKeys: [
        { key: "passing_yards_pg", label: "Pass Yds/G" },
        { key: "passing_tds_pg", label: "Pass TD/G" },
        { key: "yards_per_attempt", label: "Yards/Att" },
        { key: "rushing_yards_pg", label: "Rush Yds/G" },
        { key: "total_tds_pg", label: "Total TD/G" },
      ],
    };
  }

  if (singleGroup === "RB") {
    return {
      modeLabel: "Running Back (RB) Comparison",
      barKeys: [
        { key: "rushing_yards_pg", label: "Rushing Yards/Game", color: "#1E3A8A" },
        { key: "receiving_yards_pg", label: "Receiving Yards/Game", color: "#0284C7" },
      ],
      metrics: [
        { label: "Games with Recorded Stats", getVal: (p) => p.games_with_stats, higherIsBetter: true },
        { label: "Rushing Yards (Total)", getVal: (p) => p.totals.rushing_yards, higherIsBetter: true },
        { label: "Rushing Yards / Game", getVal: (p) => p.per_game_with_stats?.rushing_yards_pg ?? null, higherIsBetter: true },
        { label: "Yards per Carry", getVal: (p) => p.per_game_with_stats?.yards_per_carry ?? null, higherIsBetter: true },
        { label: "Rushing Touchdowns", getVal: (p) => p.totals.rushing_tds, higherIsBetter: true },
        { label: "Receptions / Targets", getVal: (p) => p.totals.receptions, format: (p) => `${p.totals.receptions} / ${p.totals.targets}`, higherIsBetter: true },
        { label: "Receiving Yards (Total)", getVal: (p) => p.totals.receiving_yards, higherIsBetter: true },
        { label: "Total Touchdowns", getVal: (p) => p.totals.total_tds, higherIsBetter: true },
      ],
      radarKeys: [
        { key: "rushing_yards_pg", label: "Rush Yds/G" },
        { key: "yards_per_carry", label: "Yards/Carry" },
        { key: "rushing_tds_pg", label: "Rush TD/G" },
        { key: "receiving_yards_pg", label: "Rec Yds/G" },
        { key: "total_tds_pg", label: "Total TD/G" },
      ],
    };
  }

  if (singleGroup === "WR" || singleGroup === "TE" || (groups.size > 0 && [...groups].every((g) => g === "WR" || g === "TE"))) {
    return {
      modeLabel: "Pass-Catcher (WR / TE) Comparison",
      barKeys: [
        { key: "receiving_yards_pg", label: "Receiving Yards/Game", color: "#1E3A8A" },
        { key: "receptions_pg", label: "Receptions/Game", color: "#0D9488" },
      ],
      metrics: [
        { label: "Games with Recorded Stats", getVal: (p) => p.games_with_stats, higherIsBetter: true },
        { label: "Receiving Yards (Total)", getVal: (p) => p.totals.receiving_yards, higherIsBetter: true },
        { label: "Receiving Yards / Game", getVal: (p) => p.per_game_with_stats?.receiving_yards_pg ?? null, higherIsBetter: true },
        { label: "Receptions / Targets", getVal: (p) => p.totals.receptions, format: (p) => `${p.totals.receptions} / ${p.totals.targets}`, higherIsBetter: true },
        { label: "Catch Rate (%)", getVal: (p) => p.per_game_with_stats?.catch_rate_pct ?? null, format: (p) => (p.per_game_with_stats?.catch_rate_pct != null ? `${p.per_game_with_stats.catch_rate_pct}%` : "—"), higherIsBetter: true },
        { label: "Yards per Reception", getVal: (p) => p.per_game_with_stats?.yards_per_reception ?? null, higherIsBetter: true },
        { label: "Receiving Touchdowns (TD)", getVal: (p) => p.totals.receiving_tds, higherIsBetter: true },
      ],
      radarKeys: [
        { key: "receiving_yards_pg", label: "Rec Yds/G" },
        { key: "receptions_pg", label: "Catches/G" },
        { key: "catch_rate_pct", label: "Catch %" },
        { key: "yards_per_reception", label: "Yds/Rec" },
        { key: "receiving_tds_pg", label: "Rec TD/G" },
      ],
    };
  }

  if (singleGroup && ["DL", "LB", "DB"].includes(singleGroup)) {
    return {
      modeLabel: `Defense (${getPositionRole(singleGroup).name}) Comparison`,
      barKeys: [
        { key: "def_tackles_solo_pg", label: "Solo Tackles/Game", color: "#1E3A8A" },
        { key: "def_sacks_pg", label: "Sacks/Game", color: "#0284C7" },
      ],
      metrics: [
        { label: "Games with Recorded Stats", getVal: (p) => p.games_with_stats, higherIsBetter: true },
        { label: "Solo Tackles (Total)", getVal: (p) => p.totals.def_tackles_solo, higherIsBetter: true },
        { label: "Assisted Tackles (Total)", getVal: (p) => p.totals.def_tackle_assists, higherIsBetter: true },
        { label: "Solo Tackles / Game", getVal: (p) => p.per_game_with_stats?.def_tackles_solo_pg ?? null, higherIsBetter: true },
        { label: "Defensive Sacks", getVal: (p) => p.totals.def_sacks, higherIsBetter: true },
        { label: "Interceptions", getVal: (p) => p.totals.def_interceptions, higherIsBetter: true },
        { label: "Passes Defended", getVal: (p) => p.totals.def_pass_defended, higherIsBetter: true },
        { label: "Defensive Touchdowns", getVal: (p) => p.totals.def_tds, higherIsBetter: true },
      ],
      radarKeys: [
        { key: "def_tackles_solo_pg", label: "Tackles/G" },
        { key: "def_sacks_pg", label: "Sacks/G" },
        { key: "def_interceptions_pg", label: "INT/G" },
        { key: "total_tds_pg", label: "TDs/G" },
      ],
    };
  }

  if (singleGroup === "SPEC") {
    return {
      modeLabel: "Special Teams Comparison",
      barKeys: [
        { key: "fg_made_pg", label: "Field Goals Made/Game", color: "#1E3A8A" },
      ],
      metrics: [
        { label: "Games with Recorded Stats", getVal: (p) => p.games_with_stats, higherIsBetter: true },
        {
          label: "Field Goals (Made / Attempted)",
          getVal: (p) => p.totals.fg_made,
          format: (p) => `${p.totals.fg_made} / ${p.totals.fg_att}`,
          higherIsBetter: true,
        },
        {
          label: "Field Goal %",
          getVal: (p) =>
            p.totals.fg_att > 0
              ? Number(((p.totals.fg_made / p.totals.fg_att) * 100).toFixed(1))
              : null,
          format: (p) =>
            p.totals.fg_att > 0
              ? `${((p.totals.fg_made / p.totals.fg_att) * 100).toFixed(1)}%`
              : "—",
          higherIsBetter: true,
        },
        {
          label: "Extra Points (Made / Attempted)",
          getVal: (p) => p.totals.pat_made,
          format: (p) => `${p.totals.pat_made} / ${p.totals.pat_att}`,
          higherIsBetter: true,
        },
        {
          label: "Extra Point %",
          getVal: (p) =>
            p.totals.pat_att > 0
              ? Number(((p.totals.pat_made / p.totals.pat_att) * 100).toFixed(1))
              : null,
          format: (p) =>
            p.totals.pat_att > 0
              ? `${((p.totals.pat_made / p.totals.pat_att) * 100).toFixed(1)}%`
              : "—",
          higherIsBetter: true,
        },
      ],
      radarKeys: [
        { key: "fg_made_pg", label: "FG Made/G" },
        { key: "total_tds_pg", label: "TDs/G" },
      ],
    };
  }

  return {
    modeLabel: "Cross-Position Comparison",
    barKeys: [
      { key: "passing_yards_pg", label: "Passing Yards/Game", color: "#1E3A8A" },
      { key: "rushing_yards_pg", label: "Rushing Yards/Game", color: "#0284C7" },
      { key: "receiving_yards_pg", label: "Receiving Yards/Game", color: "#0D9488" },
    ],
    metrics: [
      { label: "Games with Recorded Stats", getVal: (p) => p.games_with_stats, higherIsBetter: true },
      { label: "Passing Yards / Game", getVal: (p) => p.per_game_with_stats?.passing_yards_pg ?? null, higherIsBetter: true },
      { label: "Rushing Yards / Game", getVal: (p) => p.per_game_with_stats?.rushing_yards_pg ?? null, higherIsBetter: true },
      { label: "Receiving Yards / Game", getVal: (p) => p.per_game_with_stats?.receiving_yards_pg ?? null, higherIsBetter: true },
      { label: "Total Touchdowns (TD)", getVal: (p) => p.totals.total_tds, higherIsBetter: true },
    ],
    radarKeys: [
      { key: "passing_yards_pg", label: "Pass Yds/G" },
      { key: "rushing_yards_pg", label: "Rush Yds/G" },
      { key: "receiving_yards_pg", label: "Rec Yds/G" },
      { key: "total_tds_pg", label: "Total TD/G" },
      { key: "def_tackles_solo_pg", label: "Tackles/G" },
    ],
  };
}

export function ComparePage() {
  const [searchParams] = useSearchParams();
  const [slots, setSlots] = useState([null, null]); // 2 primary slots, expandable up to 4
  const [samePosOnly, setSamePosOnly] = useState(true);
  const [season, setSeason] = useState(null);
  const [seasonType, setSeasonType] = useState("REG");
  const [showRadar, setShowRadar] = useState(false);

  const [comparison, setComparison] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Pre-populate Player 1 when navigated from a Player Profile's "Compare Player" shortcut.
  useEffect(() => {
    const preselectId = searchParams.get("player");
    if (!preselectId) return undefined;
    let active = true;
    fetchPlayerProfile(preselectId)
      .then((profile) => {
        if (!active || !profile) return;
        setSlots((prev) => {
          if (prev.some((item) => item?.gsis_id === profile.gsis_id)) return prev;
          return [profile, ...prev.slice(1)];
        });
      })
      .catch(() => {
        // Ignore invalid preselected player id cleanly.
      });
    return () => {
      active = false;
    };
  }, [searchParams]);

  const selectedPlayers = useMemo(() => slots.filter(Boolean), [slots]);
  const excludeIds = useMemo(
    () => selectedPlayers.map((p) => p.gsis_id),
    [selectedPlayers]
  );
  const player1Group = slots[0]?.position_group || null;

  const updateSlot = (index, player) => {
    setSlots((prev) => prev.map((item, i) => (i === index ? player : item)));
  };

  const addExtraSlot = () => {
    if (slots.length < 4) {
      setSlots((prev) => [...prev, null]);
    }
  };

  const removeExtraSlot = (index) => {
    if (slots.length > 2) {
      setSlots((prev) => prev.filter((_, i) => i !== index));
    } else {
      updateSlot(index, null);
    }
  };

  const loadComparison = useCallback(async () => {
    if (selectedPlayers.length < 2) {
      setComparison(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await comparePlayers({
        playerIds: selectedPlayers.map((p) => p.gsis_id),
        season,
        seasonType,
      });
      setComparison(res);
    } catch (err) {
      setError(err.message || "Could not compare selected players.");
    } finally {
      setLoading(false);
    }
  }, [selectedPlayers, season, seasonType]);

  useEffect(() => {
    loadComparison();
  }, [loadComparison]);

  const profileConfig = useMemo(
    () => getComparisonProfileConfig(comparison?.players || []),
    [comparison]
  );

  const barChartData = useMemo(() => {
    if (!comparison?.players) return [];
    return comparison.players.map((p) => {
      const entry = { name: p.display_name };
      profileConfig.barKeys.forEach(({ key }) => {
        entry[key] = p.per_game_with_stats?.[key] ?? 0;
      });
      return entry;
    });
  }, [comparison, profileConfig]);

  const barYAxisConfig = useMemo(() => {
    let minVal = 0;
    let maxVal = 0;
    barChartData.forEach((row) => {
      profileConfig.barKeys.forEach(({ key }) => {
        const val = Number(row[key] ?? 0);
        if (Number.isFinite(val)) {
          if (val < minVal) minVal = val;
          if (val > maxVal) maxVal = val;
        }
      });
    });

    if (minVal >= 0) {
      return { domain: [0, "auto"], ticks: undefined };
    }

    const negFloor = Math.floor(minVal - 1);
    const posStep = Math.max(10, Math.ceil(maxVal / 4 / 10) * 10);
    const posTop = posStep * 4;
    return {
      domain: [negFloor, posTop],
      ticks: [negFloor, 0, posStep, posStep * 2, posStep * 3, posTop],
    };
  }, [barChartData, profileConfig.barKeys]);

  const radarChartData = useMemo(() => {
    if (!comparison?.players?.length) return [];
    return profileConfig.radarKeys.map(({ key, label }) => {
      const values = comparison.players.map(
        (p) => p.per_game_with_stats?.[key] ?? 0
      );
      const maxVal = Math.max(...values, 0);
      const row = { metric: label };
      comparison.players.forEach((p, idx) => {
        const raw = p.per_game_with_stats?.[key] ?? 0;
        row[`p${idx}`] = maxVal > 0 ? Math.round((raw / maxVal) * 100) : 0;
      });
      return row;
    });
  }, [comparison, profileConfig]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Player Comparison
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Pick 2 to 4 players in separate slots to compare real season or career statistics side by side.
          </p>
        </div>
        <FilterBar
          season={season}
          onSeasonChange={setSeason}
          allowAllSeasons
          seasonType={seasonType}
          onSeasonTypeChange={setSeasonType}
          seasonTypes={COMPARE_PHASE_OPTIONS}
        />
      </div>

      {/* Separate Player Search Slots + Same-Position Toggle */}
      <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Select Players to Compare
          </p>
          <div className="flex flex-wrap items-center gap-4">
            {player1Group && (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  id="compare-same-pos"
                  name="compareSamePos"
                  type="checkbox"
                  checked={samePosOnly}
                  onChange={(e) => setSamePosOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-500"
                />
                <span>Match Position Only ({player1Group})</span>
              </label>
            )}
            {slots.length < 4 && (
              <button
                type="button"
                onClick={addExtraSlot}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Player {slots.length + 1}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {slots.map((player, idx) => (
            <PlayerSearchSlot
              key={idx}
              slotLabel={`Player ${idx + 1}`}
              color={PLAYER_COLORS[idx % PLAYER_COLORS.length]}
              selectedPlayer={player}
              onSelect={(p) => updateSlot(idx, p)}
              onClear={() => removeExtraSlot(idx)}
              positionGroupFilter={
                idx > 0 && samePosOnly && player1Group ? player1Group : null
              }
              excludeIds={excludeIds}
            />
          ))}
        </div>
      </section>

      {selectedPlayers.length < 2 && (
        <EmptyState
          title="Select at least 2 players to compare"
          description="Search for Player 1 and Player 2 above to view head-to-head statistics and position-specific charts."
        />
      )}

      {selectedPlayers.length >= 2 && loading && (
        <LoadingState message="Comparing selected players..." />
      )}

      {selectedPlayers.length >= 2 && !loading && error && (
        <ErrorState
          title="Comparison failed"
          message={error}
          onRetry={loadComparison}
        />
      )}

      {selectedPlayers.length >= 2 && !loading && !error && comparison && (
        <>
          {!comparison.same_position_group && comparison.comparison_note && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <p>{comparison.comparison_note}</p>
            </div>
          )}

          <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
            <p>
              <strong>{profileConfig.modeLabel}:</strong> Per-game averages divide each player's totals by their{" "}
              <strong>Games with Recorded Stats</strong> (games where they recorded at least one official statistic; snap-only appearances are not counted).
            </p>
          </div>

          {/* Primary Bar Chart */}
          <ChartCard
            title={`${profileConfig.modeLabel} — Per-Game Averages`}
            subtitle="Divided by each player's Games with Recorded Stats"
            unit="Average per Game"
          >
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barChartData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" stroke="#64748B" fontSize={12} />
                  <YAxis
                    stroke="#64748B"
                    fontSize={12}
                    domain={barYAxisConfig.domain}
                    ticks={barYAxisConfig.ticks}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E2E8F0",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  {profileConfig.barKeys.map((bk) => (
                    <Bar
                      key={bk.key}
                      dataKey={bk.key}
                      name={bk.label}
                      fill={bk.color}
                      radius={[4, 4, 0, 0]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartCard>

          {/* Optional Collapsible Radar Chart */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setShowRadar((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              {showRadar ? "Hide Multi-Metric Radar Chart" : "Show Multi-Metric Radar Chart (Optional)"}
            </button>

            {showRadar && (
              <ChartCard
                title="Normalized Multi-Metric Profile"
                subtitle="Scaled 0–100% relative to the highest player in each metric"
                unit="% of Group Max"
              >
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radarChartData}>
                      <PolarGrid stroke="#CBD5E1" />
                      <PolarAngleAxis dataKey="metric" stroke="#475569" fontSize={11} />
                      <PolarRadiusAxis angle={30} domain={[0, 100]} fontSize={10} />
                      {comparison.players.map((p, idx) => (
                        <Radar
                          key={p.gsis_id}
                          name={p.display_name}
                          dataKey={`p${idx}`}
                          stroke={PLAYER_COLORS[idx % PLAYER_COLORS.length]}
                          fill={PLAYER_COLORS[idx % PLAYER_COLORS.length]}
                          fillOpacity={0.18}
                        />
                      ))}
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            )}
          </div>

          {/* Head-to-Head Metric Matrix with Leader Highlight */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Metric
                    </th>
                    {comparison.players.map((p, idx) => (
                      <th
                        key={p.gsis_id}
                        className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-700"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: PLAYER_COLORS[idx % PLAYER_COLORS.length] }}
                          />
                          <Link
                            to={`/players/${encodeURIComponent(p.gsis_id)}`}
                            className="hover:text-blue-700 hover:underline"
                          >
                            {p.display_name}
                          </Link>
                          <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            {p.position || "N/A"} · {getPositionRole(p.position_group).unit}
                          </span>
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {profileConfig.metrics.map((m) => {
                    const numericVals = comparison.players.map((p) => {
                      const v = m.getVal(p);
                      return typeof v === "number" ? v : null;
                    });
                    const validVals = numericVals.filter((v) => v !== null);
                    const bestVal =
                      validVals.length > 0
                        ? m.higherIsBetter
                          ? Math.max(...validVals)
                          : Math.min(...validVals)
                        : null;
                    const bestCount =
                      bestVal !== null
                        ? numericVals.filter((v) => v === bestVal).length
                        : 0;

                    return (
                      <tr key={m.label} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-700">
                          {m.label}
                        </td>
                        {comparison.players.map((p, idx) => {
                          const raw = numericVals[idx];
                          const isLeader =
                            bestVal !== null &&
                            bestCount === 1 &&
                            raw === bestVal;
                          const display = m.format
                            ? m.format(p)
                            : raw !== null
                            ? raw.toLocaleString()
                            : "—";

                          return (
                            <td
                              key={p.gsis_id}
                              className={`whitespace-nowrap px-4 py-3 text-right ${
                                isLeader
                                  ? "font-bold text-blue-800"
                                  : "text-slate-700"
                              }`}
                            >
                              {isLeader && (
                                <Trophy className="mr-1 inline h-3.5 w-3.5 text-blue-600" />
                              )}
                              {display}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
