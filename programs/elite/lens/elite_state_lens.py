"""Elite LENS connector: the state the program prints.

``src/elite.bbc`` calls ``PROClens_snapshot`` once per committed turn, and that
procedure prints exactly one JSON object on one line::

    {"ship_status":1,"credits_total":100,... ,"target_npc":-1}

This connector parses those lines, so what it reports is what the console
showed. It needs no emulator and no memory map, which is why the capsule
declares ``lens.coverage: state-observed``.

``lens/elite_lens.py`` is a different thing: a generated 6502 extractor whose
addresses were invented by the scaffold pipeline and are wired to nothing. It
is kept only as a hook for a future emulator edition.
"""

from __future__ import annotations

import json
from typing import Any

# Exactly the keys PROClens_snapshot prints, in printed order.
CAPTURE_KEYS: tuple[str, ...] = (
    "ship_status",
    "credits_total",
    "credits_lo",
    "credits_hi",
    "fuel",
    "ship_energy",
    "ship_shields",
    "laser_temp",
    "missile_count",
    "government",
    "economy",
    "tech_level",
    "target_npc",
)


def is_snapshot(line: str) -> bool:
    """True when a console line looks like a LENS snapshot, not rendered text."""
    stripped = line.strip()
    return stripped.startswith("{") and stripped.endswith("}")


def parse_snapshot(line: str) -> dict[str, Any]:
    """Parse one printed snapshot line into a state dict."""
    payload = json.loads(line.strip())
    if not isinstance(payload, dict):
        raise ValueError("an Elite snapshot is a JSON object")
    return payload


def parse_snapshots(output: str) -> list[dict[str, Any]]:
    """Every snapshot line in a console transcript, in print order."""
    return [parse_snapshot(line) for line in output.splitlines() if is_snapshot(line)]


class EliteStateLens:
    """Reads the snapshot lines the program prints.

    ``capture_all()`` returns the declared keys in declared order, so a caller
    can compare it with the manifest without knowing the print order.
    """

    def __init__(self, snapshot: str | None = None) -> None:
        self._state: dict[str, Any] = {}
        if snapshot is not None:
            self.update(snapshot)

    def update(self, snapshot: str) -> dict[str, Any]:
        self._state = parse_snapshot(snapshot)
        return self.capture_all()

    def capture_all(self) -> dict[str, Any]:
        return {key: self._state[key] for key in CAPTURE_KEYS if key in self._state}

    def missing_keys(self) -> list[str]:
        """Declared keys the last snapshot did not print."""
        return [key for key in CAPTURE_KEYS if key not in self._state]

    def unknown_keys(self) -> list[str]:
        """Printed keys the connector does not declare."""
        return [key for key in self._state if key not in CAPTURE_KEYS]
