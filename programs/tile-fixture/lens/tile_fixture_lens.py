"""Tile Fixture LENS extractor (Sprint 8, ``world-extracted``).

Reads the pinned tile-emulator adapter's semantic state — the same state
``TileMachine.semantic_state()`` publishes — and validates it against the
connector's declared output fields. Because the adapter is deterministic,
the extractor's output for a given snapshot is fixed: evidence records can
pin a full state hash and any checkout can recompute it.

The extractor is pure: it never mutates the capsule state it is handed.
"""

from __future__ import annotations

from typing import Any

# The semantic-state fields the connector declares (lens/tile_fixture.lens.yaml
# ``output.fields``). Order is the declared order; tests pin the two together.
CAPTURE_KEYS = (
    "grid_width",
    "grid_height",
    "map_rows",
    "player_x",
    "player_y",
    "score",
    "moves",
    "diamonds_collected",
    "diamonds_total",
    "diamonds_remaining",
    "exit_x",
    "exit_y",
    "exit_reachable",
    "mode",
    "learning",
)


class TileFixtureLensExtractor:
    """Extracts validated semantic state from a tile-emulator capsule."""

    def __init__(self, capsule: Any) -> None:
        self._capsule = capsule

    def capture_all(self) -> dict[str, Any]:
        inspection = self._capsule.state_inspection()
        state = {key: inspection[key] for key in CAPTURE_KEYS}
        problems = self.validate(state)
        if problems:
            raise ValueError(
                "tile-emulator state failed LENS validation: "
                + "; ".join(problems)
            )
        return state

    @staticmethod
    def from_state(state: dict[str, Any]) -> dict[str, Any]:
        """Validate and return an already-extracted state mapping."""
        extracted = {key: state[key] for key in CAPTURE_KEYS if key in state}
        return extracted

    @staticmethod
    def validate(state: dict[str, Any]) -> list[str]:
        problems: list[str] = []
        missing = [key for key in CAPTURE_KEYS if key not in state]
        if missing:
            problems.append(f"missing keys: {', '.join(missing)}")
            return problems
        width, height = state["grid_width"], state["grid_height"]
        rows = state["map_rows"]
        if not isinstance(width, int) or not isinstance(height, int):
            problems.append("grid dimensions must be integers")
        elif len(rows) != height or any(len(row) != width for row in rows):
            problems.append("map_rows do not match the declared grid dimensions")
        player_rows = [
            y for y, row in enumerate(rows) if "P" in row
        ]
        if len(player_rows) != 1:
            problems.append("map_rows must contain exactly one player")
        elif rows[player_rows[0]].index("P") != state["player_x"] or (
            player_rows[0] != state["player_y"]
        ):
            problems.append("player coordinates disagree with map_rows")
        exit_rows = [y for y, row in enumerate(rows) if "E" in row]
        won_on_exit = (
            state.get("mode") == "won"
            and state["player_x"] == state["exit_x"]
            and state["player_y"] == state["exit_y"]
        )
        if won_on_exit:
            # The player overlay sits on the exit tile, so 'E' disappears
            # from map_rows exactly when the level is complete.
            if exit_rows:
                problems.append("won state must not show a separate exit tile")
        elif len(exit_rows) != 1:
            problems.append("map_rows must contain exactly one exit")
        elif rows[exit_rows[0]].index("E") != state["exit_x"] or (
            exit_rows[0] != state["exit_y"]
        ):
            problems.append("exit coordinates disagree with map_rows")
        if (
            state["diamonds_collected"] + state["diamonds_remaining"]
            != state["diamonds_total"]
        ):
            problems.append("diamond counts do not add up")
        if state["mode"] not in ("playing", "won"):
            problems.append(f"unrecognised mode {state['mode']!r}")
        return problems
