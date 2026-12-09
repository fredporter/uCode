"""Apple Panic LENS state connector.

Parses the JSON snapshot printed by PROClens_snapshot in apple_panic.bbc.
"""

from __future__ import annotations

import json
from typing import Any, Dict, List, Optional


class ApplePanicStateLens:
    """Connector that reads Apple Panic state from printed JSON snapshots."""

    def __init__(self, emu=None):
        self._emu = emu
        self._last_snapshot: Optional[Dict[str, Any]] = None

    def is_snapshot(self, line: str) -> bool:
        """Detect if a console output line is a LENS snapshot."""
        line = line.strip()
        return (
            line.startswith("{")
            and line.endswith("}")
            and '"level"' in line
            and '"score"' in line
            and '"lives"' in line
            and '"enemies_active"' in line
        )

    def parse_snapshot(self, line: str) -> Dict[str, Any]:
        """Parse a snapshot line into a state dictionary."""
        try:
            data = json.loads(line)
        except json.JSONDecodeError:
            return self._default_state()

        # Normalize enemies_active from array of 0/1 to count
        enemies_active = data.get("enemies_active", [])
        if isinstance(enemies_active, list):
            active_count = sum(1 for v in enemies_active if v)
            data["enemies_active"] = active_count

        self._last_snapshot = data
        return data

    def capture_all(self) -> Dict[str, Any]:
        """Return the last captured snapshot or default state."""
        if self._last_snapshot is not None:
            return self._last_snapshot
        return self._default_state()

    def _default_state(self) -> Dict[str, Any]:
        """Default starting state matching program.yaml lens.capture."""
        return {
            "level": 1,
            "score": 0,
            "score_hi": 0,
            "total_score": 0,
            "lives": 3,
            "max_lives": 3,
            "enemy_count": 3,
            "hole_count": 0,
            "player_x": 16,
            "player_y": 16,
            "enemies_active": 3,
        }
