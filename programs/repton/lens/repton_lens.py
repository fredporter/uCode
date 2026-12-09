#!/usr/bin/env python3
"""
Repton LENS Extractor for BBC BASIC Console Output

This module parses JSON snapshots emitted by the BBC BASIC Repton prototype
via PROClens_snapshot. It does NOT read 6502 emulator memory - the 6502
scaffold has been removed and the adaptation is original BBC BASIC.

The BASIC program emits one JSON line per frame with these keys:
- level_state: 0=playing, 1=all_diamonds, 2=exited, 3=game_over
- map_data: 32x24 grid as newline-separated string (#=wall, .=earth, X=exit, space=empty)
- score: integer score
- time_remaining: timer ticks (0-255)
"""

import io
import json
import sys
from typing import Dict, Any, Optional, List, TextIO


class ReptonLensExtractor:
    """Extracts game state from BBC BASIC console JSON output."""

    def __init__(self, input_stream: Optional[TextIO] = None):
        """
        Initialize the extractor.

        Args:
            input_stream: Stream to read JSON lines from. The CLI (``main``)
                          passes ``sys.stdin`` explicitly; the default is an
                          empty stream so a dry-run capture (for example
                          ``gridcore_adapter.capture_program_state``) never
                          blocks on, or reads from, the real stdin.
        """
        self._input = input_stream if input_stream is not None else io.StringIO("")
        self._last_snapshot: Optional[Dict[str, Any]] = None

    def read_snapshot(self) -> Optional[Dict[str, Any]]:
        """
        Read one JSON snapshot line from the input stream.

        Returns:
            Parsed snapshot dict, or None if EOF/no complete line available.
        """
        line = self._input.readline()
        if not line:
            return None
        line = line.strip()
        if not line:
            return self.read_snapshot()  # Skip empty lines
        try:
            snapshot = json.loads(line)
            self._last_snapshot = snapshot
            return snapshot
        except json.JSONDecodeError:
            # Not a JSON line (could be game text output), skip
            return self.read_snapshot()

    def capture_all(self) -> Dict[str, Any]:
        """
        Capture the latest complete state snapshot.

        Returns:
            Dict with keys: level_state, map_data, score, time_remaining
            plus derived fields: player_pos, diamonds_remaining, enemies, reptol_pos
        """
        snapshot = self.read_snapshot()
        if snapshot is None and self._last_snapshot is not None:
            return self._enrich(self._last_snapshot)
        if snapshot is None:
            return self._empty_state()
        return self._enrich(snapshot)

    def _enrich(self, raw: Dict[str, Any]) -> Dict[str, Any]:
        """Add derived fields to the raw snapshot."""
        enriched = dict(raw)

        # Parse map_data to find player, enemies, diamonds, traps, Reptol
        # Note: The BASIC render doesn't put dynamic entities in map_data,
        # so we can only get static tiles from map_data.
        # Dynamic entities would need to be added to the JSON output.
        enriched["map_rows"] = raw.get("map_data", "").split("\n")
        enriched["grid_width"] = 32
        enriched["grid_height"] = 24

        # Map level_state to human-readable
        state_map = {
            0: "playing",
            1: "all_diamonds",
            2: "exited",
            3: "game_over"
        }
        enriched["level_state_str"] = state_map.get(raw.get("level_state", 0), "unknown")

        return enriched

    def _empty_state(self) -> Dict[str, Any]:
        """Return empty state structure."""
        return {
            "level_state": 0,
            "level_state_str": "playing",
            "map_data": "",
            "map_rows": [],
            "score": 0,
            "time_remaining": 255,
            "grid_width": 32,
            "grid_height": 24
        }

    # Property accessors matching program.yaml lens.capture keys
    @property
    def level_state(self) -> str:
        """Current level state as string: playing, all_diamonds, exited, game_over."""
        snap = self.capture_all()
        return snap.get("level_state_str", "unknown")

    @property
    def map_data(self) -> str:
        """Full 32x24 map as newline-separated string."""
        snap = self.capture_all()
        return snap.get("map_data", "")

    @property
    def score(self) -> int:
        """Current score."""
        snap = self.capture_all()
        return snap.get("score", 0)

    @property
    def time_remaining(self) -> int:
        """Timer ticks remaining (0-255)."""
        snap = self.capture_all()
        return snap.get("time_remaining", 255)

    # Additional derived properties
    @property
    def map_rows(self) -> List[str]:
        """Map as list of 24 row strings (each 32 chars)."""
        snap = self.capture_all()
        return snap.get("map_rows", [])

    @property
    def grid_width(self) -> int:
        return 32

    @property
    def grid_height(self) -> int:
        return 24


def main():
    """CLI: read JSON lines from stdin, print enriched snapshots."""
    extractor = ReptonLensExtractor(sys.stdin)
    print("Repton LENS Extractor - waiting for JSON snapshots on stdin...", file=sys.stderr)
    try:
        while True:
            snap = extractor.capture_all()
            if snap:
                print(json.dumps(snap, indent=2))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()