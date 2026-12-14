"""Sprint 8 SKIN renderer for the tile fixture.

Renders one LENS-extracted state (``TileFixtureLensExtractor.capture_all()``)
through one of the three SKIN levels — ``original``, ``corrected`` or
``enhanced`` — following the ``wireframe_status.py`` pattern: pure,
deterministic, never mutating the state it is handed, and always able to
fall back to the preserved original presentation from the same state.

The skin manifests (``*.skin.yaml`` beside this module) declare the palettes
and character mappings; this module implements their render rules:

* **original** — the map rows exactly as stored, 1:1, no framing.
* **corrected** — the same map inside an even border with a HUD line
  (score / moves / diamonds). Tiles are unchanged.
* **enhanced** — the corrected framing plus accessibility extras: the exit
  lock state in the HUD and, when learning mode is on, the hint lines.
"""

from __future__ import annotations

from typing import Any

SKIN_IDS = ("original", "corrected", "enhanced")


def _mission_line(state: dict[str, Any]) -> str:
    if state["mode"] == "won":
        return f"COMPLETE score={state['score']} moves={state['moves']}"
    remaining = state["diamonds_remaining"]
    lock = "UNLOCKED" if remaining == 0 else "LOCKED"
    return (
        f"SCORE {state['score']} MOVES {state['moves']} "
        f"DIAMONDS {state['diamonds_collected']}/{state['diamonds_total']} "
        f"EXIT {lock}"
    )


def render(state: dict[str, Any], skin: str = "corrected") -> str:
    """Render one LENS state through a SKIN level. Pure; never mutates."""
    if skin not in SKIN_IDS:
        raise ValueError(
            f"unknown SKIN {skin!r}; expected one of {', '.join(SKIN_IDS)}"
        )
    rows = list(state["map_rows"])
    if skin == "original":
        return "\n".join(rows)
    width = state["grid_width"]
    border = "+" + "-" * width + "+"
    lines = [border]
    lines.extend(f"|{row}|" for row in rows)
    lines.append(border)
    lines.append(_mission_line(state))
    if skin == "enhanced":
        if state.get("learning"):
            for hint in state.get("hints", []):
                lines.append(f"HINT: {hint}")
        if state["exit_reachable"]:
            lines.append("PATH: exit reachable from player")
    return "\n".join(lines)


def render_inspection(
    inspection: dict[str, Any], skin: str = "corrected"
) -> str:
    """Render a full ``state_inspection()`` mapping (state plus hints)."""
    return render(dict(inspection), skin=skin)


def original_presentation(state: dict[str, Any]) -> str:
    """The preserved original view of one state: the map rows exactly as stored."""
    return "\n".join(state["map_rows"])
