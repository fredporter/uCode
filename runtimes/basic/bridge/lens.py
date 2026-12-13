"""
LENS — viewport-mapping layer for BBCSDL output.

Translates raw BBCSDL text-mode output into a structured cell grid
suitable for consumption by GridCore viewport widgets.
"""

import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone


@dataclass
class CellSnapshot:
    row: int
    col: int
    char: str = " "
    foreground: int = 7   # default white
    background: int = 0   # default black
    blink: bool = False

    def to_dict(self) -> dict:
        return {
            "row": self.row,
            "col": self.col,
            "char": self.char,
            "foreground": self.foreground,
            "background": self.background,
            "blink": self.blink,
        }


@dataclass
class LensViewport:
    cols: int = 80
    rows: int = 24
    cells: list[list[CellSnapshot]] = field(default_factory=list)

    def __post_init__(self):
        if not self.cells:
            self.cells = [
                [CellSnapshot(row=r, col=c) for c in range(self.cols)]
                for r in range(self.rows)
            ]

    def set_cell(
        self,
        row: int,
        col: int,
        char: str,
        fg: int = 7,
        bg: int = 0,
        blink: bool = False,
    ) -> None:
        """Update a single cell in the viewport grid."""
        if 0 <= row < self.rows and 0 <= col < self.cols:
            self.cells[row][col] = CellSnapshot(
                row=row, col=col, char=char, foreground=fg,
                background=bg, blink=blink,
            )

    def clear(self):
        """Reset all cells to blank."""
        for row in range(self.rows):
            for col in range(self.cols):
                self.cells[row][col] = CellSnapshot(row=row, col=col)

    def to_grid(self) -> dict:
        """Export viewport as a grid-format dict."""
        return {
            "cols": self.cols,
            "rows": self.rows,
            "cells": [
                cell.to_dict()
                for row in self.cells
                for cell in row
            ],
        }


class LensRenderer:
    """
    High-level renderer: accept BBCSDL output lines and drive a
    LensViewport, optionally applying SKIN theme transformations.
    """

    def __init__(self, cols: int = 80, rows: int = 24):
        self.viewport = LensViewport(cols=cols, rows=rows)
        self._cursor_row = 0
        self._cursor_col = 0
        self._current_fg = 7
        self._current_bg = 0

    def feed_line(self, line: str) -> None:
        """Render a single line of BBCSDL text output."""
        for char in line:
            if char == "\n":
                self._cursor_row += 1
                self._cursor_col = 0
                continue

            if self._cursor_row < self.viewport.rows:
                self.viewport.set_cell(
                    row=self._cursor_row,
                    col=self._cursor_col,
                    char=char,
                    fg=self._current_fg,
                    bg=self._current_bg,
                )
                self._cursor_col += 1

                if self._cursor_col >= self.viewport.cols:
                    self._cursor_col = 0
                    self._cursor_row += 1

    def set_colours(self, fg: int, bg: int) -> None:
        """Set foreground/background colours for subsequent writes."""
        self._current_fg = fg
        self._current_bg = bg

    def reset(self) -> None:
        """Clear viewport and reset cursor."""
        self.viewport.clear()
        self._cursor_row = 0
        self._cursor_col = 0


# ── uCode 2 semantic-state export ───────────────────────────────────
# Sprint 10 delivers a stable semantic runtime-state export for uCode 2:
# a LENS capture_all() dict is wrapped into a uvox/2 manifest whose
# behaviorRefs carry the captured key/value pairs. Only the frozen uvox/2
# envelope is used (no schema change), so the result validates against
# uCode2/schemas/uvox-2.schema.json.

UVOX_V2_FORMAT = "uvox/2"


def validate_uvox_v2(value):
    """Validate a uvox/2 manifest against its required envelope.

    Mirrors the required structure of ``uCode2/schemas/uvox-2.schema.json`` the
    same way ``ucode_runtime.connector`` mirrors the SKIN/LENS schemas: a
    hand-written check with no ``jsonschema`` dependency. Returns ``{"valid":
    bool, "errors": [str, ...]}`` so callers get structured diagnostics.
    """
    errors: list[str] = []
    if not isinstance(value, dict):
        return {"valid": False, "errors": ["root must be an object"]}

    if value.get("format") != UVOX_V2_FORMAT:
        errors.append(f'format must be "uvox/2", got {value.get("format")!r}')

    for key in ("exportId", "createdAt", "sourceVersion"):
        if not isinstance(value.get(key), str):
            errors.append(f"{key} must be a string")

    geography = value.get("geography")
    if not isinstance(geography, dict):
        errors.append("geography must be an object")
    else:
        if not isinstance(geography.get("projection"), str):
            errors.append("geography.projection must be a string")
        bounds = geography.get("bounds")
        if not isinstance(bounds, dict):
            errors.append("geography.bounds must be an object")
        else:
            for key in ("latMin", "latMax", "lonMin", "lonMax"):
                if not isinstance(bounds.get(key), (int, float)):
                    errors.append(f"geography.bounds.{key} must be a number")
        layer_grid = geography.get("layerGrid")
        if not isinstance(layer_grid, dict):
            errors.append("geography.layerGrid must be an object")
        else:
            if layer_grid.get("cols") != 80:
                errors.append("geography.layerGrid.cols must be 80")
            if layer_grid.get("rows") != 96:
                errors.append("geography.layerGrid.rows must be 96")
        if geography.get("worldLevelStep") != 100:
            errors.append("geography.worldLevelStep must be 100")
        if geography.get("firstSurfaceLevel") != 200:
            errors.append("geography.firstSurfaceLevel must be 200")

    provenance = value.get("provenance")
    if not isinstance(provenance, dict):
        errors.append("provenance must be an object")
    elif not isinstance(provenance.get("exportedBy"), str):
        errors.append("provenance.exportedBy must be a string")

    for key in (
        "layerMaps",
        "sprites",
        "bobs",
        "bobPlacements",
        "teletextPages",
        "interactionRegions",
        "behaviorRefs",
    ):
        if not isinstance(value.get(key), list):
            errors.append(f"{key} must be an array")

    return {"valid": not errors, "errors": errors}


def export_semantic_state_uvox2(
    semantic_state,
    *,
    lens_id,
    source_version,
    exported_by,
    export_id=None,
    created_at=None,
):
    """Wrap a LENS ``capture_all()`` semantic-state dict into a uvox/2 manifest.

    The captured key/value pairs travel in a single ``behaviorRef`` whose
    ``type`` is ``semantic-state``; this keeps the frozen uvox/2 envelope intact
    while giving uCode 2 a stable place to import the state.
    """
    return {
        "format": UVOX_V2_FORMAT,
        "exportId": export_id or str(uuid.uuid4()),
        "createdAt": created_at or datetime.now(timezone.utc).isoformat(),
        "sourceVersion": source_version,
        "geography": {
            "projection": "equirectangular",
            "bounds": {"latMin": -90, "latMax": 90, "lonMin": -180, "lonMax": 180},
            "layerGrid": {"cols": 80, "rows": 96},
            "worldLevelStep": 100,
            "firstSurfaceLevel": 200,
        },
        "provenance": {"exportedBy": exported_by},
        "layerMaps": [],
        "sprites": [],
        "bobs": [],
        "bobPlacements": [],
        "teletextPages": [],
        "interactionRegions": [],
        "behaviorRefs": [
            {
                "ref": f"lens:{lens_id}",
                "type": "semantic-state",
                "description": f"LENS {lens_id} captured semantic state",
                "params": dict(semantic_state),
            }
        ],
    }