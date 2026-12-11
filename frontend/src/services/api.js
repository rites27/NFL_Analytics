/**
 * Environment-based FastAPI client wrapper.
 * Uses VITE_API_BASE_URL (defaulting to http://localhost:8000/api for local dev).
 */

const RAW_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";

export const API_BASE_URL = RAW_BASE_URL.replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, isNetworkError = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.isNetworkError = isNetworkError;
  }
}

const REQUEST_TIMEOUT_MS = 65000;

async function requestJson(path, params = {}) {
  const url = new URL(`${API_BASE_URL}${path}`);
  Object.entries(params).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      value.forEach((item) => {
        if (item !== undefined && item !== null && item !== "") {
          url.searchParams.append(key, String(item));
        }
      });
    } else if (value !== undefined && value !== null && value !== "") {
      url.searchParams.append(key, String(value));
    }
  });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw new ApiError(
        "The server took too long to respond (request timed out). If the server is waking up from sleep, please click Retry in a few seconds.",
        0,
        true
      );
    }
    throw new ApiError(
      "Unable to reach the NFL Analytics backend API. Make sure the FastAPI server is running or waking up, then try again.",
      0,
      true
    );
  } finally {
    clearTimeout(timeoutId);
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detail =
      payload && typeof payload.detail === "string"
        ? payload.detail
        : `Request failed with status ${response.status}`;
    throw new ApiError(detail, response.status, false);
  }

  return payload;
}

export function fetchHealth() {
  return requestJson("/health");
}

export function fetchDashboardOverview({ season, seasonType = "REG" } = {}) {
  return requestJson("/dashboard/overview", {
    season,
    season_type: seasonType,
  });
}

export function fetchHistoricalAnalytics() {
  return requestJson("/analytics/historical");
}

export function fetchTeams({ conference, division, activeOnly = false } = {}) {
  return requestJson("/teams", {
    conference,
    division,
    active_only: activeOnly,
  });
}

export function fetchPlayers({
  search,
  position,
  positionGroup,
  team,
  season,
  page = 1,
  pageSize = 25,
} = {}) {
  return requestJson("/players", {
    search,
    position,
    position_group: positionGroup,
    team,
    season,
    page,
    page_size: pageSize,
  });
}

export function fetchPlayerProfile(gsisId) {
  return requestJson(`/players/${encodeURIComponent(gsisId)}`);
}

export function fetchPlayerCareer(gsisId, { seasonType = "REG" } = {}) {
  return requestJson(`/players/${encodeURIComponent(gsisId)}/career`, {
    season_type: seasonType,
  });
}

export function fetchPlayerSeasons(gsisId, { seasonType = "REG" } = {}) {
  return requestJson(`/players/${encodeURIComponent(gsisId)}/seasons`, {
    season_type: seasonType,
  });
}

export function fetchPlayerGames(
  gsisId,
  { season, seasonType = "ALL", page = 1, pageSize = 25 } = {}
) {
  return requestJson(`/players/${encodeURIComponent(gsisId)}/games`, {
    season,
    season_type: seasonType,
    page,
    page_size: pageSize,
  });
}

export function comparePlayers({
  playerIds,
  season,
  seasonType = "REG",
} = {}) {
  return requestJson("/players/compare", {
    player_ids: playerIds,
    season,
    season_type: seasonType,
  });
}

export function fetchTeamSeasonAnalytics(
  teamAbbr,
  season,
  { seasonType = "REG" } = {}
) {
  return requestJson(
    `/teams/${encodeURIComponent(teamAbbr)}/seasons/${season}`,
    { season_type: seasonType }
  );
}

export function fetchSeasons() {
  return requestJson("/seasons");
}

export function fetchSeasonStandings(season) {
  return requestJson(`/seasons/${season}/standings`);
}

export function fetchSuperBowls() {
  return requestJson("/super-bowls");
}

export function fetchLeaders({
  category = "passing_yards",
  season,
  seasonType = "REG",
  minGames = 1,
  positionGroup,
  page = 1,
  pageSize = 20,
} = {}) {
  return requestJson("/leaders", {
    category,
    season,
    season_type: seasonType,
    min_games: minGames,
    position_group: positionGroup,
    page,
    page_size: pageSize,
  });
}

export function fetchMLOverview() {
  return requestJson("/ml/overview");
}

export function fetchMLPredictions({
  target = "passing_yards",
  season,
  limit = 100,
} = {}) {
  return requestJson("/ml/predictions", {
    target,
    season,
    limit,
  });
}

export function fetchMLUpcoming({
  target,
  positionGroup,
  team,
  search,
  page = 1,
  pageSize = 20,
} = {}) {
  return requestJson("/ml/upcoming", {
    target,
    position_group: positionGroup,
    team,
    search,
    page,
    page_size: pageSize,
  });
}
