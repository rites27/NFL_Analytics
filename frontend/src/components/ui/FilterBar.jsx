import React from "react";

const SEASONS = Array.from({ length: 12 }, (_, idx) => 2026 - idx);

export function FilterBar({
  season,
  onSeasonChange,
  seasonType,
  onSeasonTypeChange,
  allowAllSeasons = false,
  seasonTypes = [
    { value: "REG", label: "Regular Season" },
    { value: "POST", label: "Postseason" },
  ],
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
      {onSeasonChange && (
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <span>Season</span>
          <select
            id="filter-season"
            name="season"
            value={season ?? ""}
            onChange={(e) =>
              onSeasonChange(e.target.value ? Number(e.target.value) : null)
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            {allowAllSeasons && <option value="">All Seasons</option>}
            {SEASONS.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </label>
      )}

      {onSeasonTypeChange && (
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <span>Season Phase</span>
          <select
            id="filter-season-type"
            name="seasonType"
            value={seasonType}
            onChange={(e) => onSeasonTypeChange(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            {seasonTypes.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
