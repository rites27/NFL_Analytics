"""Shared pagination and helper schemas."""

from __future__ import annotations

import math
from pydantic import BaseModel


def compute_total_pages(total: int, page_size: int) -> int:
    """Return total page count (at least 0) for a given total and page_size."""
    if total <= 0 or page_size <= 0:
        return 0
    return math.ceil(total / page_size)


class TeamBadge(BaseModel):
    """Compact team identity and branding fields."""

    team_abbr: str
    team_name: str
    team_nick: str
    team_conf: str
    team_division: str
    team_color: str
    team_color2: str
    team_logo_espn: str
    team_wordmark: str
