"""uCode Runtime BOB (Blitter Object) Engine over 4×4 Dot Lattice.

Implements canonical specifications from:
- global-knowledge/standards/GRIDCORE-STANDARDS.json
- global-knowledge/standards/DEVICE-DISPLAY-STANDARDS.md

Sprint 6a contract (parity with ``packages/gridcore/src/coordinates/bob.ts``,
the single BOB authority): versioned sprite banks, per-instance ``z_index``
blit order, opt-in per-instance background save/restore, AABB collision,
and a timing split — CPU time is engine-owned and never read here;
simulation is ``step``-driven; ``delta_ms``/``fixed_step_ms`` pace
presentation. Placing an undefined BOB raises (no auto-define placeholder).
"""
from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

DOT_PX: int = 4
MAX_BOB_DIM_PX: int = 128
MAX_BOB_DIM_DOTS: int = MAX_BOB_DIM_PX // DOT_PX  # 32 dots
MAX_BOB_RAM_BYTES: int = 128 * 1024  # 128 KB
MAX_BOB_GIF_BYTES: int = 60 * 1024  # 60 KB

# Sprite-bank format revision (Sprint 6a), mirroring the TS authority.
SPRITE_BANK_VERSION: int = 1


@dataclass
class BobFrame:
    width_dots: int
    height_dots: int
    data: bytes | bytearray
    duration_ms: int = 83


@dataclass
class BobDefinition:
    id: str | int
    width_dots: int
    height_dots: int
    frames: List[BobFrame] = field(default_factory=list)
    transparent_index: int = 0
    name: str = ""
    # Versioned sprite bank this definition belongs to (Sprint 6a). When
    # set, the bank must be registered before the definition is accepted.
    bank_id: Optional[str | int] = None
    # Optional custom AABB in dots ``(x, y, w, h)``; defaults to full frame.
    collision_box: Optional[Tuple[float, float, float, float]] = None

    @property
    def width_px(self) -> int:
        return self.width_dots * DOT_PX

    @property
    def height_px(self) -> int:
        return self.height_dots * DOT_PX

    @property
    def ram_footprint_bytes(self) -> int:
        # width * height * frames * 1 byte
        num_frames = max(1, len(self.frames))
        return self.width_px * self.height_px * num_frames


@dataclass
class BobInstance:
    id: str | int
    def_id: str | int
    x_dots: int
    y_dots: int
    vx_dots: int = 0
    vy_dots: int = 0
    active_frame: int = 0
    elapsed_ms: int = 0
    visible: bool = True
    # Blit order (Sprint 6a): lower first, ties keep placement order.
    z_index: int = 0
    bank_id: Optional[str | int] = None
    collision_box: Optional[Tuple[float, float, float, float]] = None

    @property
    def x_px(self) -> int:
        return self.x_dots * DOT_PX

    @property
    def y_px(self) -> int:
        return self.y_dots * DOT_PX


@dataclass
class SpriteBank:
    """A versioned container of BOB definitions (Sprint 6a)."""

    id: str | int
    definitions: List[BobDefinition] = field(default_factory=list)
    version: int = SPRITE_BANK_VERSION


def create_sprite_bank(
    bank_id: str | int,
    definitions: List[BobDefinition],
) -> SpriteBank:
    """Build a sprite bank, tagging every definition with the bank id."""
    for definition in definitions:
        if definition.bank_id is not None and definition.bank_id != bank_id:
            raise ValueError(
                f"BOB '{definition.id}' belongs to bank '{definition.bank_id}', "
                f"not '{bank_id}'; refusing to re-tag"
            )
    tagged = [
        definition
        if definition.bank_id == bank_id
        else BobDefinition(
            id=definition.id,
            width_dots=definition.width_dots,
            height_dots=definition.height_dots,
            frames=definition.frames,
            transparent_index=definition.transparent_index,
            name=definition.name,
            bank_id=bank_id,
            collision_box=definition.collision_box,
        )
        for definition in definitions
    ]
    return SpriteBank(id=bank_id, definitions=tagged)


@dataclass
class SavedPixelBackground:
    """Background pixels captured under one BOB before a blit (Sprint 6a)."""

    origin_x_px: int
    origin_y_px: int
    width_px: int
    height_px: int
    pixels: bytearray


@dataclass
class SavedGridBackground:
    """Grid cells captured under one BOB before a blit (Sprint 6a)."""

    register_name: str
    cells: List[Tuple[int, int, Dict[str, Any]]]

    @property
    def x_px(self) -> int:
        return self.x_dots * DOT_PX

    @property
    def y_px(self) -> int:
        return self.y_dots * DOT_PX


class BobBlitterRuntime:
    """Runtime BOB manager tracking active sprites over the 4×4 dot lattice."""

    def __init__(self) -> None:
        self.definitions: Dict[str | int, BobDefinition] = {}
        self.instances: Dict[str | int, BobInstance] = {}
        self.banks: Dict[str | int, SpriteBank] = {}
        self._saved_pixel_backgrounds: Dict[str | int, SavedPixelBackground] = {}
        self._saved_grid_backgrounds: Dict[str | int, SavedGridBackground] = {}
        self._fixed_step_accumulator_ms: float = 0.0

    def _validate_definition(
        self,
        b_def: BobDefinition,
        registering_bank_id: Optional[str | int] = None,
    ) -> None:
        if (
            b_def.width_dots > MAX_BOB_DIM_DOTS
            or b_def.height_dots > MAX_BOB_DIM_DOTS
        ):
            raise ValueError(
                f"BOB '{b_def.id}' dimensions ({b_def.width_dots * DOT_PX}x{b_def.height_dots * DOT_PX}px) "
                f"exceed maximum {MAX_BOB_DIM_PX}x{MAX_BOB_DIM_PX}px"
            )
        if b_def.ram_footprint_bytes > MAX_BOB_RAM_BYTES:
            raise ValueError(
                f"BOB '{b_def.id}' memory footprint ({b_def.ram_footprint_bytes} bytes) "
                f"exceeds maximum {MAX_BOB_RAM_BYTES} bytes"
            )
        if (
            b_def.bank_id is not None
            and b_def.bank_id != registering_bank_id
            and b_def.bank_id not in self.banks
        ):
            raise ValueError(
                f"BOB '{b_def.id}' belongs to unregistered sprite bank "
                f"'{b_def.bank_id}'. Call define_bank() first."
            )

    def define_bank(self, bank: SpriteBank) -> SpriteBank:
        """Register a versioned sprite bank and all of its definitions."""
        if bank.version != SPRITE_BANK_VERSION:
            raise ValueError(
                f"Sprite bank '{bank.id}' has unsupported version {bank.version} "
                f"(expected {SPRITE_BANK_VERSION})"
            )
        for definition in bank.definitions:
            if definition.bank_id is not None and definition.bank_id != bank.id:
                raise ValueError(
                    f"BOB '{definition.id}' belongs to bank '{definition.bank_id}', "
                    f"not '{bank.id}'; refusing to register in bank '{bank.id}'"
                )
        for definition in bank.definitions:
            self._validate_definition(definition, registering_bank_id=bank.id)
        self.banks[bank.id] = bank
        for definition in bank.definitions:
            self.definitions[definition.id] = definition
        return bank

    def get_bank(self, bank_id: str | int) -> Optional[SpriteBank]:
        return self.banks.get(bank_id)

    def list_bank_definitions(self, bank_id: str | int) -> List[BobDefinition]:
        return [d for d in self.definitions.values() if d.bank_id == bank_id]

    def define_bob(
        self,
        id: str | int,
        width_dots: int,
        height_dots: int,
        frames: Optional[List[BobFrame]] = None,
        transparent_index: int = 0,
        name: str = "",
        bank_id: Optional[str | int] = None,
        collision_box: Optional[Tuple[float, float, float, float]] = None,
    ) -> BobDefinition:
        frames_list = frames or [
            BobFrame(
                width_dots=width_dots,
                height_dots=height_dots,
                data=b"\x00" * (width_dots * height_dots),
            )
        ]

        b_def = BobDefinition(
            id=id,
            width_dots=width_dots,
            height_dots=height_dots,
            frames=frames_list,
            transparent_index=transparent_index,
            name=name,
            bank_id=bank_id,
            collision_box=collision_box,
        )

        self._validate_definition(b_def)

        self.definitions[id] = b_def
        return b_def

    def define_bob_definition(self, b_def: BobDefinition) -> BobDefinition:
        """Register a pre-built definition (e.g. from `create_sprite_bank`)."""
        self._validate_definition(b_def)
        self.definitions[b_def.id] = b_def
        return b_def

    def bob(
        self,
        id: str | int,
        x_dots: int,
        y_dots: int,
        frame: Optional[int] = None,
        z_index: Optional[int] = None,
    ) -> BobInstance:
        """Place or move BOB instance at dot lattice coordinates (AMOS BOB id, x, y, frame)."""
        if z_index is not None and not float(z_index).is_integer():
            raise ValueError(f"BOB '{id}' z_index must be an integer, got {z_index}")
        inst = self.instances.get(id)
        if not inst:
            b_def = self.definitions.get(id)
            if b_def is None:
                raise ValueError(
                    f"Cannot place undefined BOB '{id}'. Call define_bob() first."
                )
            inst = BobInstance(
                id=id,
                def_id=id,
                x_dots=int(round(x_dots)),
                y_dots=int(round(y_dots)),
                active_frame=(frame % len(b_def.frames)) if frame is not None else 0,
                visible=True,
                z_index=int(z_index) if z_index is not None else 0,
                bank_id=b_def.bank_id,
                collision_box=b_def.collision_box,
            )
            self.instances[id] = inst
        else:
            inst.x_dots = int(round(x_dots))
            inst.y_dots = int(round(y_dots))
            if frame is not None:
                b_def = self.definitions.get(inst.def_id)
                num_frames = len(b_def.frames) if b_def else 1
                inst.active_frame = frame % num_frames
            if z_index is not None:
                inst.z_index = int(z_index)
            inst.visible = True
        return inst

    def ordered_instances(self) -> List[BobInstance]:
        """Instances in blit order: ascending z_index, ties keep placement order."""
        return sorted(self.instances.values(), key=lambda inst: inst.z_index)

    def bob_off(
        self,
        id: str | int,
        *,
        pixel_buffer: Optional[bytearray] = None,
        buf_width_px: Optional[int] = None,
        buf_height_px: Optional[int] = None,
        grid: Optional[List[List[Dict[str, Any]]]] = None,
        register_name: str = "square",
    ) -> None:
        """Hide BOB (AMOS BOB OFF id), restoring saved backgrounds when targets given."""
        inst = self.instances.get(id)
        if inst:
            if pixel_buffer is not None and buf_width_px and buf_height_px:
                self.restore_pixel_background(id, pixel_buffer, buf_width_px, buf_height_px)
            if grid is not None:
                self.restore_grid_background(id, grid, register_name)
            inst.visible = False

    def remove_bob(self, id: str | int) -> bool:
        self._saved_pixel_backgrounds.pop(id, None)
        self._saved_grid_backgrounds.pop(id, None)
        return self.instances.pop(id, None) is not None

    def _frame_for(self, inst: BobInstance) -> Optional[BobFrame]:
        b_def = self.definitions.get(inst.def_id)
        if b_def is None or not b_def.frames:
            return None
        return b_def.frames[inst.active_frame % len(b_def.frames)]

    def save_pixel_background(
        self,
        inst: BobInstance,
        buffer: bytearray,
        buf_width_px: int,
        buf_height_px: int,
    ) -> None:
        frame = self._frame_for(inst)
        b_def = self.definitions.get(inst.def_id)
        width_dots = frame.width_dots if frame else (b_def.width_dots if b_def else 0)
        height_dots = frame.height_dots if frame else (b_def.height_dots if b_def else 0)
        origin_x = max(0, inst.x_dots * DOT_PX)
        origin_y = max(0, inst.y_dots * DOT_PX)
        end_x = min(buf_width_px, (inst.x_dots + width_dots) * DOT_PX)
        end_y = min(buf_height_px, (inst.y_dots + height_dots) * DOT_PX)
        width_px = max(0, end_x - origin_x)
        height_px = max(0, end_y - origin_y)
        pixels = bytearray(width_px * height_px)
        for row in range(height_px):
            src = (origin_y + row) * buf_width_px + origin_x
            pixels[row * width_px : (row + 1) * width_px] = buffer[src : src + width_px]
        self._saved_pixel_backgrounds[inst.id] = SavedPixelBackground(
            origin_x_px=origin_x,
            origin_y_px=origin_y,
            width_px=width_px,
            height_px=height_px,
            pixels=pixels,
        )

    def restore_pixel_background(
        self,
        id: str | int,
        buffer: bytearray,
        buf_width_px: int,
        buf_height_px: int,
    ) -> bool:
        saved = self._saved_pixel_backgrounds.get(id)
        if saved is None:
            return False
        for row in range(saved.height_px):
            target_y = saved.origin_y_px + row
            if target_y < 0 or target_y >= buf_height_px:
                continue
            for col in range(saved.width_px):
                target_x = saved.origin_x_px + col
                if target_x < 0 or target_x >= buf_width_px:
                    continue
                buffer[target_y * buf_width_px + target_x] = saved.pixels[row * saved.width_px + col]
        del self._saved_pixel_backgrounds[id]
        return True

    def save_grid_background(
        self,
        inst: BobInstance,
        grid: List[List[Dict[str, Any]]],
        register_name: str = "square",
    ) -> None:
        frame = self._frame_for(inst)
        if frame is None:
            return
        dot_w, dot_h = (2, 2) if register_name == "square" else (3, 5)
        num_rows = len(grid)
        num_cols = len(grid[0]) if num_rows else 0
        seen: Dict[Tuple[int, int], Dict[str, Any]] = {}
        for dy in range(frame.height_dots):
            for dx in range(frame.width_dots):
                col = (inst.x_dots + dx) // dot_w
                row = (inst.y_dots + dy) // dot_h
                if 0 <= row < num_rows and 0 <= col < num_cols and (row, col) not in seen:
                    seen[(row, col)] = dict(grid[row][col])
        self._saved_grid_backgrounds[inst.id] = SavedGridBackground(
            register_name=register_name,
            cells=[(row, col, cell) for (row, col), cell in seen.items()],
        )

    def restore_grid_background(
        self,
        id: str | int,
        grid: List[List[Dict[str, Any]]],
        register_name: str = "square",
    ) -> bool:
        saved = self._saved_grid_backgrounds.get(id)
        if saved is None or saved.register_name != register_name:
            return False
        for row, col, cell in saved.cells:
            if 0 <= row < len(grid) and 0 <= col < len(grid[row]):
                grid[row][col] = dict(cell)
        del self._saved_grid_backgrounds[id]
        return True

    def has_saved_background(self, id: str | int) -> bool:
        return id in self._saved_pixel_backgrounds or id in self._saved_grid_backgrounds

    def blit_to_pixel_buffer(
        self,
        buffer: bytearray,
        buf_width_px: int,
        buf_height_px: int,
        *,
        save_background: bool = False,
    ) -> None:
        """Blit visible BOBs (1 dot = 4×4 px) in z-order with clipping."""
        for inst in self.ordered_instances():
            if not inst.visible:
                continue
            frame = self._frame_for(inst)
            b_def = self.definitions.get(inst.def_id)
            if frame is None or b_def is None:
                continue
            if save_background:
                self.save_pixel_background(inst, buffer, buf_width_px, buf_height_px)
            trans = b_def.transparent_index
            origin_x = inst.x_dots * DOT_PX
            origin_y = inst.y_dots * DOT_PX
            for dy in range(frame.height_dots):
                for dx in range(frame.width_dots):
                    color = frame.data[dy * frame.width_dots + dx]
                    if color == trans or color == 0:
                        continue
                    base_x = origin_x + dx * DOT_PX
                    base_y = origin_y + dy * DOT_PX
                    for py in range(DOT_PX):
                        target_y = base_y + py
                        if target_y < 0 or target_y >= buf_height_px:
                            continue
                        for px in range(DOT_PX):
                            target_x = base_x + px
                            if 0 <= target_x < buf_width_px:
                                buffer[target_y * buf_width_px + target_x] = color

    def blit_to_grid_buffer(
        self,
        grid: List[List[Dict[str, Any]]],
        register_name: str = "square",
        *,
        save_background: bool = False,
    ) -> None:
        """Blit visible BOBs onto a cell grid (dict cells) in z-order."""
        dot_w, dot_h = (2, 2) if register_name == "square" else (3, 5)
        num_rows = len(grid)
        num_cols = len(grid[0]) if num_rows else 0
        for inst in self.ordered_instances():
            if not inst.visible:
                continue
            frame = self._frame_for(inst)
            b_def = self.definitions.get(inst.def_id)
            if frame is None or b_def is None:
                continue
            if save_background:
                self.save_grid_background(inst, grid, register_name)
            trans = b_def.transparent_index
            for dy in range(frame.height_dots):
                for dx in range(frame.width_dots):
                    color = frame.data[dy * frame.width_dots + dx]
                    if color == trans or color == 0:
                        continue
                    col = (inst.x_dots + dx) // dot_w
                    row = (inst.y_dots + dy) // dot_h
                    if 0 <= row < num_rows and 0 <= col < num_cols:
                        current = grid[row][col]
                        grid[row][col] = {"char": "▣", "fg": color, "bg": current.get("bg", 0)}

    def step(
        self,
        delta_ms: int,
        bounds_dots: Optional[Tuple[int, int, int, int]] = None,
        bounce: bool = True,
        *,
        fixed_step_ms: Optional[float] = None,
    ) -> None:
        """Step all active BOB instances on the dot lattice.

        Timing split (Sprint 6a): CPU time is engine-owned and never read
        here; simulation advances by ``step`` calls (velocity is dots per
        step); ``delta_ms``/``fixed_step_ms`` pace presentation only. The
        default preserves legacy behaviour exactly.
        """
        if fixed_step_ms is not None and not fixed_step_ms > 0:
            raise ValueError(f"fixed_step_ms must be positive, got {fixed_step_ms}")
        simulated_ms = delta_ms
        sim_steps = 1
        if fixed_step_ms is not None:
            self._fixed_step_accumulator_ms += delta_ms
            sim_steps = int(self._fixed_step_accumulator_ms // fixed_step_ms)
            simulated_ms = sim_steps * fixed_step_ms
            self._fixed_step_accumulator_ms -= simulated_ms
        for inst in self.instances.values():
            if not inst.visible:
                continue

            b_def = self.definitions.get(inst.def_id)
            w = b_def.width_dots if b_def else 2
            h = b_def.height_dots if b_def else 2

            for _ in range(sim_steps):
                inst.x_dots += inst.vx_dots
                inst.y_dots += inst.vy_dots
                if bounds_dots:
                    min_x, min_y, max_x, max_y = bounds_dots
                    if inst.x_dots < min_x:
                        inst.x_dots = min_x
                        if bounce:
                            inst.vx_dots = -inst.vx_dots
                    elif inst.x_dots + w > max_x:
                        inst.x_dots = max_x - w
                        if bounce:
                            inst.vx_dots = -inst.vx_dots
                    if inst.y_dots < min_y:
                        inst.y_dots = min_y
                        if bounce:
                            inst.vy_dots = -inst.vy_dots
                    elif inst.y_dots + h > max_y:
                        inst.y_dots = max_y - h
                        if bounce:
                            inst.vy_dots = -inst.vy_dots

            if b_def and len(b_def.frames) > 1:
                inst.elapsed_ms += simulated_ms
                cur_dur = b_def.frames[inst.active_frame].duration_ms
                while inst.elapsed_ms >= cur_dur and cur_dur > 0:
                    inst.elapsed_ms -= cur_dur
                    inst.active_frame = (inst.active_frame + 1) % len(b_def.frames)
                    cur_dur = b_def.frames[inst.active_frame].duration_ms

    def _collision_rect(
        self, inst: BobInstance
    ) -> Tuple[float, float, float, float]:
        box = inst.collision_box
        if box is None:
            b_def = self.definitions.get(inst.def_id)
            box = b_def.collision_box if b_def else None
        if box is not None:
            return box
        b_def = self.definitions.get(inst.def_id)
        w = b_def.width_dots if b_def else 2
        h = b_def.height_dots if b_def else 2
        return (inst.x_dots, inst.y_dots, w, h)

    def check_collisions(self) -> List[Tuple[BobInstance, BobInstance]]:
        """Return colliding pairs on dot lattice (AABB only, Sprint 6a)."""
        active = [b for b in self.instances.values() if b.visible]
        collisions: List[Tuple[BobInstance, BobInstance]] = []

        for i in range(len(active)):
            for j in range(i + 1, len(active)):
                b1 = active[i]
                b2 = active[j]
                x1, y1, w1, h1 = self._collision_rect(b1)
                x2, y2, w2, h2 = self._collision_rect(b2)

                left = max(x1, x2)
                right = min(x1 + w1, x2 + w2)
                top = max(y1, y2)
                bottom = min(y1 + h1, y2 + h2)

                if left < right and top < bottom:
                    collisions.append((b1, b2))

        return collisions

    def clear(self) -> None:
        self.instances.clear()
        self._saved_pixel_backgrounds.clear()
        self._saved_grid_backgrounds.clear()
        self._fixed_step_accumulator_ms = 0.0

    def reset(self) -> None:
        self.clear()
        self.definitions.clear()
        self.banks.clear()

    def parse_basic_bob_line(self, line: str) -> Optional[Dict[str, Any]]:
        """Parse BASIC / AMOS BOB instruction."""
        trimmed = line.strip()
        # Strip optional leading line numbers (e.g. '100 BOB 1, 10, 20, 0')
        trimmed = re.sub(r"^\d+\s+", "", trimmed)
        # BOB OFF id
        m_off = re.match(r"^BOB\s+OFF\s+(\d+|[a-zA-Z0-9_]+)", trimmed, re.IGNORECASE)
        if m_off:
            bob_id = int(m_off.group(1)) if m_off.group(1).isdigit() else m_off.group(1)
            self.bob_off(bob_id)
            return {"action": "bob_off", "id": bob_id}

        # BOB id, x, y, image_or_frame
        m_bob = re.match(
            r"^BOB\s+(\d+|[a-zA-Z0-9_]+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)(?:\s*,\s*([^\s,]+))?",
            trimmed,
            re.IGNORECASE,
        )
        if m_bob:
            raw_id = m_bob.group(1)
            bob_id = int(raw_id) if raw_id.isdigit() else raw_id
            x = int(m_bob.group(2))
            y = int(m_bob.group(3))
            frame_or_asset = m_bob.group(4)

            frame = None
            asset = None
            if frame_or_asset:
                cleaned = frame_or_asset.strip("\"'")
                if cleaned.isdigit():
                    frame = int(cleaned)
                else:
                    asset = cleaned

            inst = self.bob(bob_id, x, y, frame=frame)
            return {
                "action": "bob",
                "id": bob_id,
                "x_dots": x,
                "y_dots": y,
                "frame": frame,
                "asset": asset,
                "instance": inst,
            }

        return None
