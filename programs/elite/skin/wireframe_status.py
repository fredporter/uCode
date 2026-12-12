"""Sprint 9 wireframe/status SKIN experiment renderer.

Renders a deterministic wireframe-style status panel from the Elite BASIC
prototype's printed LENS snapshot (the JSON line ``PROClens_snapshot`` prints,
read by ``lens/elite_state_lens.py``). This is a research experiment: it is
not wired into the catalogue, the capsule keeps ``teletext-classic`` as its
default skin, and the original presentation is always recoverable via
:func:`original_presentation`.

The renderer is pure: it never mutates the lens state it is handed, and the
same snapshot always produces the same panel, so it can be golden-tested.
"""

from __future__ import annotations

import json
from typing import Any

SHIP_STATUS_LABELS = {
    0: "DOCKED",
    1: "IN FLIGHT",
    2: "DOCKING",
    3: "JUMPING",
}

_BAR_WIDTH = 16


def _bar(value: int, maximum: int) -> str:
    """One `#`/`.` gauge of fixed width; out-of-range values clamp, never raise."""
    if maximum <= 0:
        return "." * _BAR_WIDTH
    filled = max(0, min(_BAR_WIDTH, round(value * _BAR_WIDTH / maximum)))
    return "#" * filled + "." * (_BAR_WIDTH - filled)


def _int(state: dict[str, Any], key: str) -> int:
    value = state.get(key, 0)
    return value if isinstance(value, int) and not isinstance(value, bool) else 0


def render_status(
    *,
    lens_snapshot: str | None = None,
    lens: Any | None = None,
) -> str:
    """Render the experiment panel from a snapshot line or a lens object.

    Exactly one input is required. A lens object must expose ``capture_all()``
    (``EliteStateLens`` does); its state is read, never mutated.
    """
    if (lens_snapshot is None) == (lens is None):
        raise ValueError("pass exactly one of lens_snapshot= or lens=")
    if lens_snapshot is not None:
        state = json.loads(lens_snapshot)
        if not isinstance(state, dict):
            raise ValueError("an Elite snapshot is a JSON object")
    else:
        state = dict(lens.capture_all())

    status = _int(state, "ship_status")
    label = SHIP_STATUS_LABELS.get(status, "UNKNOWN")
    target = _int(state, "target_npc")
    target_text = f"TARGET {target}" if target >= 0 else "NO TARGET"
    def row(content: str) -> str:
        return f"| {content:<30} |"

    lines = [
        "+--------------------------------+",
        row(f"ELITE STATUS  {label}"),
        "+--------------------------------+",
        row(f"CREDITS {_int(state, 'credits_total'):>10}"),
        row(f"FUEL    [{_bar(_int(state, 'fuel'), 70)}] {_int(state, 'fuel'):>3}"),
        row(
            f"ENERGY  [{_bar(_int(state, 'ship_energy'), 255)}] "
            f"{_int(state, 'ship_energy'):>3}"
        ),
        row(
            f"SHIELD  [{_bar(_int(state, 'ship_shields'), 255)}] "
            f"{_int(state, 'ship_shields'):>3}"
        ),
        row(
            f"LASER   [{_bar(_int(state, 'laser_temp'), 255)}] "
            f"{_int(state, 'laser_temp'):>3}"
        ),
        row(f"MISSILES {_int(state, 'missile_count'):>2}  {target_text}"),
        row(
            f"GOV {_int(state, 'government')} ECO {_int(state, 'economy')} "
            f"TECH {_int(state, 'tech_level'):>2}"
        ),
        "+--------------------------------+",
    ]
    return "\n".join(lines)


def original_presentation(lens_snapshot: str) -> str:
    """The preserved original view of one snapshot: plain `key: value` lines.

    Kept deliberately independent of the experiment panel so toggling back to
    the original presentation never depends on panel layout. The input is the
    same printed snapshot line the experiment renders from.
    """
    state = json.loads(lens_snapshot)
    if not isinstance(state, dict):
        raise ValueError("an Elite snapshot is a JSON object")
    return "\n".join(f"{key}: {state[key]}" for key in sorted(state))
