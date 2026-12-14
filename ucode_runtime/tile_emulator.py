"""Pinned tile-emulator capsule adapter (Sprint 8 — enhanced legacy slice).

This module is the first *pinned emulator capsule adapter* in uCode: a small,
deterministic tile machine that runs a lawful, catalogue-owned fixture image
(``programs/tile-fixture/src/level1.tiles``, CC0-1.0) behind the same capsule
boundary the BBC Console capsules use::

    control -> capsule -> runtime events/state -> LENS -> GridCore -> SKIN

It exists because Sprint 8 asks for a pinned emulator capsule proving
preservation plus reversible enhancement, while no BBC Micro emulator binary
and no proprietary media exist on this host (see
``programs/elite/research/probes.py``): Elite and Amiga stay honest research
records. The adapter therefore emulates the *contract* — a fingerprinted
media image, a version-pinned engine, deterministic input, save/restore,
state inspection, learning mode and replay — against media uCode is allowed
to redistribute, instead of claiming a commercial title runs.

Determinism is the point: the machine has no clock, no RNG and no ambient
input. The same media bytes plus the same command log always produce the same
state and the same snapshot fingerprint, which is what makes deterministic
replay (and the compatibility evidence recorded for the fixture) provable in
any checkout.

The engine is *pinned* the way the Depot BBC Console is pinned
(``ucode_runtime/basic_depot.py``): :func:`emulator_fingerprint` hashes this
module's own source, and the capsule record
(``programs/tile-fixture/capsule.yaml``) carries that digest. Editing the
adapter without re-pinning the capsule, the LENS connector and the evidence
fails the launch predicate in ``ucode_runtime/software_library.py``.
"""

from __future__ import annotations

import hashlib
import json
from collections import deque
from pathlib import Path
from typing import Any

EMULATOR_FORMAT = "ucode-tile-emulator/1"
EMULATOR_ID = "ucode-tile-machine"
EMULATOR_VERSION = "1.0.0"
EMULATOR_SOURCE = "ucode_runtime/tile_emulator.py"

SNAPSHOT_FORMAT = "ucode-tile-snapshot/1"

# Media vocabulary. '#' wall, '.' earth (diggable), ' ' empty (dug/air),
# '*' diamond, 'P' player start, 'E' exit (locked until every diamond is
# collected). The player is *not* stored in the tile grid; OBS overlays it.
WALL = "#"
EARTH = "."
EMPTY = " "
DIAMOND = "*"
PLAYER = "P"
EXIT = "E"
TILE_VOCABULARY = frozenset({WALL, EARTH, EMPTY, DIAMOND, PLAYER, EXIT})

EARTH_SCORE = 1
DIAMOND_SCORE = 10

INPUT_COMMANDS = ("up", "down", "left", "right", "wait", "learn")
_DIRECTIONS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}

REPO_ROOT = Path(__file__).resolve().parents[1]


class MediaError(ValueError):
    """The media image is not a well-formed tile-fixture image."""


class SnapshotError(ValueError):
    """A snapshot cannot be restored into this capsule."""


def media_fingerprint(media: bytes) -> str:
    """SHA-256 of a media image — the version fingerprint the capsule pins."""
    return hashlib.sha256(media).hexdigest()


def emulator_fingerprint(source_path: Path | None = None) -> str:
    """SHA-256 of the pinned emulator source (the Depot-style engine pin)."""
    path = source_path or (REPO_ROOT / EMULATOR_SOURCE)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def parse_media(media: bytes) -> tuple[list[list[str]], tuple[int, int]]:
    """Parse media bytes into (tiles, player start), or raise MediaError.

    The image is UTF-8 rows of equal length over :data:`TILE_VOCABULARY`
    with exactly one player start, exactly one exit, at least one diamond
    and at least one earth tile. The player start becomes EMPTY in the
    returned grid (the player is tracked separately).
    """
    try:
        text = media.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise MediaError(f"media is not UTF-8 text: {exc}") from exc
    rows = [line.rstrip("\r") for line in text.split("\n")]
    while rows and rows[-1] == "":
        rows.pop()
    if not rows:
        raise MediaError("media image is empty")
    width = len(rows[0])
    if width == 0:
        raise MediaError("media image has an empty first row")
    tiles: list[list[str]] = []
    player: tuple[int, int] | None = None
    exits = 0
    diamonds = 0
    earth = 0
    for y, row in enumerate(rows):
        if len(row) != width:
            raise MediaError(f"media row {y} has width {len(row)}, expected {width}")
        parsed_row: list[str] = []
        for x, char in enumerate(row):
            if char not in TILE_VOCABULARY:
                raise MediaError(f"media has unknown tile {char!r} at ({x},{y})")
            if char == PLAYER:
                if player is not None:
                    raise MediaError("media has more than one player start")
                player = (x, y)
                char = EMPTY
            elif char == EXIT:
                exits += 1
            elif char == DIAMOND:
                diamonds += 1
            elif char == EARTH:
                earth += 1
            parsed_row.append(char)
        tiles.append(parsed_row)
    if player is None:
        raise MediaError("media has no player start ('P')")
    if exits != 1:
        raise MediaError(f"media must have exactly one exit, found {exits}")
    if diamonds == 0:
        raise MediaError("media has no diamonds to collect")
    if earth == 0:
        raise MediaError("media has no earth to dig")
    return tiles, player


def canonical_snapshot_bytes(snapshot: dict[str, Any]) -> bytes:
    """The one byte form a snapshot fingerprint is computed over."""
    return json.dumps(
        snapshot, sort_keys=True, separators=(",", ":"), ensure_ascii=False
    ).encode("utf-8")


def snapshot_sha256(snapshot: dict[str, Any]) -> str:
    return hashlib.sha256(canonical_snapshot_bytes(snapshot)).hexdigest()


class TileMachine:
    """The deterministic tile machine behind the capsule adapter.

    Rules (v1, deliberately small and fully inspectable): each movement
    command spends one turn; walls block; earth is dug into empty air for
    :data:`EARTH_SCORE`; a diamond is collected for :data:`DIAMOND_SCORE`;
    the exit is locked until every diamond is collected, then entering it
    wins. ``wait`` spends a turn in place. ``learn`` toggles learning mode
    and does not spend a turn. There is no gravity, enemy or RNG in v1 —
    every state change is spelled out in the events :meth:`apply` returns.
    """

    def __init__(self, media: bytes) -> None:
        self._media_sha256 = media_fingerprint(media)
        self._initial_tiles, self._initial_player = parse_media(media)
        self._height = len(self._initial_tiles)
        self._width = len(self._initial_tiles[0]) if self._initial_tiles else 0
        self._diamonds_total = sum(row.count(DIAMOND) for row in self._initial_tiles)
        self.reset()

    def reset(self) -> None:
        self._tiles = [list(row) for row in self._initial_tiles]
        self._player = self._initial_player
        self._score = 0
        self._moves = 0
        self._diamonds_collected = 0
        self._mode = "playing"
        self._learning = False

    @property
    def media_sha256(self) -> str:
        return self._media_sha256

    @property
    def width(self) -> int:
        return self._width

    @property
    def height(self) -> int:
        return self._height

    @property
    def diamonds_total(self) -> int:
        return self._diamonds_total

    @property
    def diamonds_remaining(self) -> int:
        return self._diamonds_total - self._diamonds_collected

    def map_rows(self) -> list[str]:
        """The tile grid as strings, with the player overlaid as 'P'."""
        rows = ["".join(row) for row in self._tiles]
        x, y = self._player
        rows[y] = rows[y][:x] + PLAYER + rows[y][x + 1 :]
        return rows

    def exit_position(self) -> tuple[int, int]:
        for y, row in enumerate(self._tiles):
            if EXIT in row:
                return row.index(EXIT), y
        raise MediaError("media has no exit")  # unreachable: parse_media gates

    def exit_reachable(self) -> bool:
        """True when a non-wall path from the player reaches the exit."""
        start = self._player
        goal = self.exit_position()
        seen = {start}
        frontier = deque([start])
        while frontier:
            x, y = frontier.popleft()
            if (x, y) == goal:
                return True
            for dx, dy in _DIRECTIONS.values():
                nx, ny = x + dx, y + dy
                if (
                    0 <= nx < self._width
                    and 0 <= ny < self._height
                    and (nx, ny) not in seen
                    and self._tiles[ny][nx] != WALL
                ):
                    seen.add((nx, ny))
                    frontier.append((nx, ny))
        return False

    def semantic_state(self) -> dict[str, Any]:
        """The LENS-observed state shape the connector declares."""
        x, y = self._player
        return {
            "grid_width": self._width,
            "grid_height": self._height,
            "map_rows": self.map_rows(),
            "player_x": x,
            "player_y": y,
            "score": self._score,
            "moves": self._moves,
            "diamonds_collected": self._diamonds_collected,
            "diamonds_total": self._diamonds_total,
            "diamonds_remaining": self.diamonds_remaining,
            "exit_x": self.exit_position()[0],
            "exit_y": self.exit_position()[1],
            "exit_reachable": self.exit_reachable(),
            "mode": self._mode,
            "learning": self._learning,
        }

    def learning_hints(self) -> list[str]:
        """Deterministic learning-mode hints derived from the live state."""
        if not self._learning:
            return []
        x, y = self._player
        hints = [f"You are at ({x}, {y}) with {self._score} points."]
        if self.diamonds_remaining:
            hints.append(
                f"Collect {self.diamonds_remaining} more diamond(s) "
                f"to unlock the exit."
            )
        elif self._mode == "playing":
            hints.append("All diamonds collected — the exit is unlocked.")
        if self._mode == "won":
            hints.append(
                f"Level complete in {self._moves} moves with {self._score} points."
            )
        return hints

    def snapshot(self) -> dict[str, Any]:
        x, y = self._player
        return {
            "format": SNAPSHOT_FORMAT,
            "mediaSha256": self._media_sha256,
            "gridWidth": self._width,
            "gridHeight": self._height,
            "diamondsTotal": self._diamonds_total,
            "player": [x, y],
            "tiles": ["".join(row) for row in self._tiles],
            "score": self._score,
            "moves": self._moves,
            "diamondsCollected": self._diamonds_collected,
            "mode": self._mode,
            "learning": self._learning,
        }

    def restore(self, snapshot: dict[str, Any]) -> None:
        if not isinstance(snapshot, dict):
            raise SnapshotError("snapshot must be a JSON object")
        if snapshot.get("format") != SNAPSHOT_FORMAT:
            raise SnapshotError(
                f"snapshot format must be {SNAPSHOT_FORMAT!r}, "
                f"got {snapshot.get('format')!r}"
            )
        if snapshot.get("mediaSha256") != self._media_sha256:
            raise SnapshotError(
                "snapshot media fingerprint does not match this capsule's media"
            )
        if (
            snapshot.get("gridWidth") != self._width
            or snapshot.get("gridHeight") != self._height
            or snapshot.get("diamondsTotal") != self._diamonds_total
        ):
            raise SnapshotError("snapshot dimensions do not match this media")
        rows = snapshot.get("tiles")
        if (
            not isinstance(rows, list)
            or len(rows) != self._height
            or not all(
                isinstance(row, str) and len(row) == self._width for row in rows
            )
        ):
            raise SnapshotError("snapshot tiles do not match the media grid")
        tiles: list[list[str]] = []
        for row in rows:
            parsed: list[str] = []
            for char in row:
                if char not in TILE_VOCABULARY or char == PLAYER:
                    raise SnapshotError(
                        "snapshot tiles must not contain the player overlay "
                        "or unknown tiles"
                    )
                parsed.append(char)
            tiles.append(parsed)
        player = snapshot.get("player")
        if (
            not isinstance(player, list)
            or len(player) != 2
            or not all(
                isinstance(v, int) and not isinstance(v, bool) for v in player
            )
        ):
            raise SnapshotError("snapshot player must be an [x, y] pair")
        px, py = player
        if not (0 <= px < self._width and 0 <= py < self._height):
            raise SnapshotError("snapshot player is outside the grid")
        if tiles[py][px] == WALL:
            raise SnapshotError("snapshot player is inside a wall")
        mode = snapshot.get("mode")
        if mode not in ("playing", "won"):
            raise SnapshotError(f"snapshot mode {mode!r} is not recognised")
        for key in ("score", "moves", "diamondsCollected"):
            value = snapshot.get(key)
            if not isinstance(value, int) or isinstance(value, bool) or value < 0:
                raise SnapshotError(
                    f"snapshot {key} must be a non-negative integer"
                )
        if snapshot["diamondsCollected"] > self._diamonds_total:
            raise SnapshotError(
                "snapshot collected more diamonds than the media holds"
            )
        self._tiles = tiles
        self._player = (px, py)
        self._score = snapshot["score"]
        self._moves = snapshot["moves"]
        self._diamonds_collected = snapshot["diamondsCollected"]
        self._mode = mode
        self._learning = bool(snapshot.get("learning", False))

    def apply(self, command: str) -> list[dict[str, Any]]:
        """Apply one control command; return the events it produced."""
        if not isinstance(command, str):
            raise ValueError("control command must be a string")
        command = command.strip().lower()
        if command not in INPUT_COMMANDS:
            raise ValueError(
                f"unknown control command {command!r}; "
                f"expected one of {', '.join(INPUT_COMMANDS)}"
            )
        if command == "learn":
            self._learning = not self._learning
            return [{"type": "learn", "enabled": self._learning}]
        if self._mode == "won":
            return [{"type": "blocked", "reason": "finished"}]
        self._moves += 1
        if command == "wait":
            return [{"type": "wait", "moves": self._moves}]
        dx, dy = _DIRECTIONS[command]
        x, y = self._player
        nx, ny = x + dx, y + dy
        if not (0 <= nx < self._width and 0 <= ny < self._height):
            return [{"type": "blocked", "reason": "edge", "moves": self._moves}]
        tile = self._tiles[ny][nx]
        if tile == WALL:
            return [{"type": "blocked", "reason": "wall", "moves": self._moves}]
        if tile == EXIT and self.diamonds_remaining:
            return [
                {
                    "type": "blocked",
                    "reason": "exit-locked",
                    "remaining": self.diamonds_remaining,
                    "moves": self._moves,
                }
            ]
        events: list[dict[str, Any]] = []
        self._player = (nx, ny)
        if tile == EARTH:
            self._tiles[ny][nx] = EMPTY
            self._score += EARTH_SCORE
            events.append(
                {"type": "dig", "x": nx, "y": ny, "score": self._score}
            )
        elif tile == DIAMOND:
            self._tiles[ny][nx] = EMPTY
            self._score += DIAMOND_SCORE
            self._diamonds_collected += 1
            events.append(
                {
                    "type": "collect",
                    "x": nx,
                    "y": ny,
                    "score": self._score,
                    "remaining": self.diamonds_remaining,
                }
            )
        events.append(
            {"type": "move", "from": [x, y], "to": [nx, ny], "moves": self._moves}
        )
        if tile == EXIT:
            self._mode = "won"
            events.append(
                {"type": "won", "score": self._score, "moves": self._moves}
            )
        return events


class TileEmulatorCapsule:
    """The pinned emulator capsule adapter: lifecycle over a TileMachine.

    Implements the capsule lifecycle the Software Library spec requires —
    ``probe``, ``verify``, ``start``, ``input``, ``pause``/``resume``,
    ``snapshot``/``restore``, ``status`` and ``stop`` — for the fixture,
    plus deterministic ``replay`` of a recorded command log from a fresh
    start.
    """

    def __init__(self, media: bytes) -> None:
        self._media = bytes(media)
        self._machine = TileMachine(self._media)
        self._log: list[str] = []
        self._paused = False
        self._stopped = False

    @property
    def media_sha256(self) -> str:
        return self._machine.media_sha256

    @property
    def media_bytes(self) -> int:
        return len(self._media)

    def probe(self) -> dict[str, Any]:
        try:
            fingerprint = emulator_fingerprint()
        except OSError:
            fingerprint = None
        return {
            "format": EMULATOR_FORMAT,
            "emulator": {
                "id": EMULATOR_ID,
                "version": EMULATOR_VERSION,
                "source": EMULATOR_SOURCE,
                "sha256": fingerprint,
                "pinned": fingerprint is not None,
            },
            "media": {
                "sha256": self.media_sha256,
                "bytes": len(self._media),
                "gridWidth": self._machine.width,
                "gridHeight": self._machine.height,
                "diamonds": self._machine.diamonds_total,
            },
            "capabilities": {
                "deterministic": True,
                "saveRestore": True,
                "stateInspection": True,
                "learningMode": True,
                "replay": True,
            },
        }

    def verify(self, media: bytes | None = None) -> dict[str, Any]:
        """Re-fingerprint (optionally supplied) media against this capsule."""
        candidate = self._media if media is None else bytes(media)
        expected = media_fingerprint(candidate)
        TileMachine(candidate)  # raises MediaError when the image is malformed
        return {
            "verified": expected == self.media_sha256,
            "mediaSha256": expected,
            "emulatorSha256": emulator_fingerprint(),
        }

    def start(self) -> None:
        self._machine.reset()
        self._log = []
        self._paused = False
        self._stopped = False

    def stop(self) -> None:
        self._stopped = True
        self._paused = False

    def pause(self) -> None:
        self._paused = True

    def resume(self) -> None:
        self._paused = False

    def input(self, command: str) -> list[dict[str, Any]]:
        if self._stopped:
            raise RuntimeError("capsule is stopped; call start() to play again")
        if self._paused:
            raise RuntimeError("capsule is paused; call resume() to play")
        events = self._machine.apply(command)
        self._log.append(command.strip().lower())
        return events

    @property
    def command_log(self) -> list[str]:
        return list(self._log)

    def replay(self, commands: list[str]) -> dict[str, Any]:
        """Reset, replay a command log, and return the final snapshot."""
        self.start()
        for command in commands:
            self.input(command)
        return self.snapshot()

    def snapshot(self) -> dict[str, Any]:
        return self._machine.snapshot()

    def restore(self, snapshot: dict[str, Any]) -> None:
        self._machine.restore(snapshot)
        self._log = []
        self._paused = False
        self._stopped = False

    def state_inspection(self) -> dict[str, Any]:
        state = self._machine.semantic_state()
        state["hints"] = self._machine.learning_hints()
        return state

    def status(self) -> dict[str, Any]:
        return {
            "format": "ucode-tile-capsule-status/1",
            "emulator": self.probe()["emulator"],
            "mediaSha256": self.media_sha256,
            "paused": self._paused,
            "stopped": self._stopped,
            "turnsLogged": len(self._log),
            "state": self.state_inspection(),
        }


def replay_media(media: bytes, commands: list[str]) -> dict[str, Any]:
    """Replay a command log against fresh media; return the final snapshot."""
    return TileEmulatorCapsule(media).replay(list(commands))
