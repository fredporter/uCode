"""Tests for uCode runtime BOB blitter engine over 4×4 dot lattice."""
import pytest
from ucode_runtime.bob_blitter import (
    BobBlitterRuntime,
    BobFrame,
    create_sprite_bank,
    DOT_PX,
    MAX_BOB_DIM_DOTS,
    MAX_BOB_RAM_BYTES,
    SPRITE_BANK_VERSION,
)


def test_bob_blitter_invariants():
    assert DOT_PX == 4
    assert MAX_BOB_DIM_DOTS == 32  # 128 / 4
    assert MAX_BOB_RAM_BYTES == 128 * 1024


def test_define_bob_within_budget():
    runtime = BobBlitterRuntime()
    # 16x16 dots = 64x64 px
    b_def = runtime.define_bob(
        id=1,
        width_dots=16,
        height_dots=16,
        frames=[
            BobFrame(width_dots=16, height_dots=16, data=b"\x01" * 256),
            BobFrame(width_dots=16, height_dots=16, data=b"\x02" * 256),
        ],
        name="hero_sprite",
    )
    assert b_def.width_px == 64
    assert b_def.height_px == 64
    assert b_def.ram_footprint_bytes == 64 * 64 * 2


def test_define_bob_rejects_oversized():
    runtime = BobBlitterRuntime()
    with pytest.raises(ValueError, match="exceed maximum"):
        runtime.define_bob(id="giant", width_dots=33, height_dots=10)


def test_parse_basic_bob_commands():
    runtime = BobBlitterRuntime()
    runtime.define_bob(id=1, width_dots=2, height_dots=2, name="hero")

    # Parse BOB 1, 10, 20, "hero.gif"
    res1 = runtime.parse_basic_bob_line('BOB 1, 10, 20, "hero.gif"')
    assert res1 is not None
    assert res1["action"] == "bob"
    assert res1["id"] == 1
    assert res1["x_dots"] == 10
    assert res1["y_dots"] == 20
    assert res1["asset"] == "hero.gif"

    inst = runtime.instances[1]
    assert inst.x_dots == 10
    assert inst.y_dots == 20
    assert inst.x_px == 40
    assert inst.y_px == 80
    assert inst.visible is True

    # Parse BOB OFF 1
    res2 = runtime.parse_basic_bob_line("BOB OFF 1")
    assert res2 is not None
    assert res2["action"] == "bob_off"
    assert inst.visible is False


def test_bob_step_and_collision_detection():
    runtime = BobBlitterRuntime()
    runtime.define_bob(id=1, width_dots=2, height_dots=2)
    runtime.define_bob(id=2, width_dots=2, height_dots=2)
    runtime.bob(1, 0, 0)
    runtime.bob(2, 5, 0)

    # Initial: no collision (0..2 vs 5..7)
    assert len(runtime.check_collisions()) == 0

    # Move BOB 1 towards BOB 2
    runtime.instances[1].vx_dots = 4
    runtime.step(50)
    # BOB 1 at x=4, BOB 2 at x=5 -> overlap between 4..6 and 5..7
    collisions = runtime.check_collisions()
    assert len(collisions) == 1
    assert (collisions[0][0].id, collisions[0][1].id) == (1, 2)


def test_bob_parade_demo_script():
    from pathlib import Path
    demo_path = Path(__file__).resolve().parent.parent / "programs" / "demos" / "bob_parade.bas"
    assert demo_path.exists(), f"Demo script missing: {demo_path}"

    runtime = BobBlitterRuntime()
    # Sprint 6a D2: placing an undefined BOB raises. The parade is a parser
    # fixture, so its two BOBs are defined before parsing (S6-7 caveats the
    # "verified" evidence basis in the catalogue).
    runtime.define_bob(id=1, width_dots=4, height_dots=4, name="Pulse Walker")
    runtime.define_bob(id=2, width_dots=4, height_dots=4, name="Cosmic Orbiter")
    parsed_commands = []

    for line in demo_path.read_text().splitlines():
        res = runtime.parse_basic_bob_line(line)
        if res:
            parsed_commands.append(res)

    # bob_parade.bas contains:
    # BOB 1, 10, 15, 0
    # BOB 2, 60, 30, 0
    # BOB 1, 14, 17, 1
    # BOB 2, 56, 27, 1
    # BOB 1, 18, 19, 2
    # BOB 2, 52, 24, 2
    # BOB 1, 22, 21, 3
    # BOB 2, 48, 21, 3
    # BOB 1, 76, 46, 0
    # BOB 2, 2, 2, 0
    # BOB OFF 1
    # BOB OFF 2
    assert len(parsed_commands) == 12
    assert parsed_commands[0]["action"] == "bob"
    assert parsed_commands[0]["id"] == 1
    assert parsed_commands[0]["x_dots"] == 10
    assert parsed_commands[0]["y_dots"] == 15

    # Check that both BOBs were tracked and finally turned off
    assert 1 in runtime.instances
    assert 2 in runtime.instances
    assert runtime.instances[1].visible is False
    assert runtime.instances[2].visible is False


def test_undefined_bob_raises_no_auto_define():
    runtime = BobBlitterRuntime()
    with pytest.raises(ValueError, match="undefined BOB"):
        runtime.bob(99, 0, 0)
    assert 99 not in runtime.definitions


def test_sprite_banks_z_order_and_background_save():
    from ucode_runtime.bob_blitter import BobDefinition

    runtime = BobBlitterRuntime()
    hero = BobDefinition(
        id="hero",
        width_dots=1,
        height_dots=1,
        frames=[BobFrame(width_dots=1, height_dots=1, data=b"\x01")],
    )
    bank = create_sprite_bank("main", [hero])
    assert bank.version == SPRITE_BANK_VERSION
    runtime.define_bank(bank)
    assert [d.id for d in runtime.list_bank_definitions("main")] == ["hero"]

    stray = BobDefinition(
        id="stray",
        width_dots=1,
        height_dots=1,
        frames=[BobFrame(width_dots=1, height_dots=1, data=b"\x02")],
        bank_id="ghost",
    )
    with pytest.raises(ValueError, match="unregistered sprite bank"):
        runtime.define_bob_definition(stray)

    runtime.define_bob(
        id="low",
        width_dots=1,
        height_dots=1,
        frames=[BobFrame(width_dots=1, height_dots=1, data=b"\x03")],
    )
    runtime.bob("hero", 0, 0, z_index=10)
    runtime.bob("low", 0, 0, z_index=-1)
    with pytest.raises(ValueError, match="z_index must be an integer"):
        runtime.bob("low", 0, 0, z_index=1.5)

    buffer = bytearray(b"\x09" * 256)
    runtime.blit_to_pixel_buffer(buffer, 16, 16, save_background=True)
    assert buffer[0] == 1  # hero (z 10) painted over low (z -1)
    runtime.bob_off("hero", pixel_buffer=buffer, buf_width_px=16, buf_height_px=16)
    # Per-instance save: hero captured the background *over* low (z -1), so
    # restoring hero reveals low again — the documented overlap artifact.
    assert buffer[0] == 3
    assert not runtime.has_saved_background("hero")


def test_fixed_step_accumulation():
    runtime = BobBlitterRuntime()
    runtime.define_bob(
        id="hero",
        width_dots=1,
        height_dots=1,
        frames=[
            BobFrame(width_dots=1, height_dots=1, data=b"\x01", duration_ms=100),
            BobFrame(width_dots=1, height_dots=1, data=b"\x02", duration_ms=100),
        ],
    )
    inst = runtime.bob("hero", 0, 0)
    inst.vx_dots = 2
    runtime.step(30, fixed_step_ms=50)
    assert inst.x_dots == 0
    runtime.step(30, fixed_step_ms=50)
    assert inst.x_dots == 2
    runtime.step(100, fixed_step_ms=50)
    assert inst.x_dots == 6
    assert inst.active_frame == 1
    with pytest.raises(ValueError, match="fixed_step_ms must be positive"):
        runtime.step(10, fixed_step_ms=0)

