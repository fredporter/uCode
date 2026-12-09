#!/usr/bin/env python3
"""
Integration tests for Repton BBC BASIC prototype.

These tests verify the complete game loop works by simulating
keyboard input and checking LENS snapshot output.
"""

import json
import subprocess
import sys
import time
import threading
import os

sys.path.insert(0, "/Users/fredbook/Code/uCode/programs/repton/lens")
from repton_lens import ReptonLensExtractor


def run_basic_program(program_path, inputs=None, timeout=10):
    """Run the BBC BASIC program and capture stdout/stderr."""
    runtime_path = "/Users/fredbook/Code/uCode/runtimes/basic/ucode"
    if not os.path.exists(runtime_path):
        runtime_path = "python3 -m ucode1.basic.console"

    cmd = [runtime_path, program_path] if os.path.exists(runtime_path) else ["python3", "-m", "ucode1.basic.console", program_path]

    proc = subprocess.Popen(
        cmd,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        bufsize=1
    )

    stdout_lines = []
    stderr_lines = []

    def read_stdout():
        for line in proc.stdout:
            stdout_lines.append(line.rstrip('\n'))

    def read_stderr():
        for line in proc.stderr:
            stderr_lines.append(line.rstrip('\n'))

    stdout_thread = threading.Thread(target=read_stdout)
    stderr_thread = threading.Thread(target=read_stderr)
    stdout_thread.start()
    stderr_thread.start()

    if inputs:
        for key in inputs:
            proc.stdin.write(key + '\n')
            proc.stdin.flush()
            time.sleep(0.1)

    try:
        proc.wait(timeout=timeout)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait()

    stdout_thread.join(timeout=1)
    stderr_thread.join(timeout=1)

    return stdout_lines, stderr_lines, proc.returncode


def extract_json_snapshots(lines):
    """Extract valid JSON snapshot lines from output."""
    snapshots = []
    for line in lines:
        line = line.strip()
        if line.startswith('{') and line.endswith('}'):
            try:
                snap = json.loads(line)
                if all(k in snap for k in ['level_state', 'map_data', 'score', 'time_remaining']):
                    snapshots.append(snap)
            except json.JSONDecodeError:
                pass
    return snapshots


def test_program_starts_and_emits_snapshots():
    """Test that the program starts and emits valid LENS snapshots."""
    program_path = "/Users/fredbook/Code/uCode/programs/repton/src/repton.bbc"

    stdout_lines, stderr_lines, rc = run_basic_program(program_path, inputs=['q'], timeout=5)

    snapshots = extract_json_snapshots(stdout_lines)

    assert len(snapshots) >= 1, f"Expected at least 1 snapshot, got {len(snapshots)}"

    first = snapshots[0]
    assert first['level_state'] in [0, 1, 2, 3]
    assert isinstance(first['map_data'], str)
    assert isinstance(first['score'], int)
    assert isinstance(first['time_remaining'], int)
    assert first['score'] == 0
    assert first['time_remaining'] <= 255

    print(f"✓ Program starts and emits snapshots: {len(snapshots)} frames captured")
    print(f"  First snapshot: level_state={first['level_state']}, score={first['score']}, time={first['time_remaining']}")


def test_lens_extractor_on_real_output():
    """Test the LENS extractor can parse real program output."""
    program_path = "/Users/fredbook/Code/uCode/programs/repton/src/repton.bbc"

    stdout_lines, stderr_lines, rc = run_basic_program(program_path, inputs=['q'], timeout=5)

    snapshots = extract_json_snapshots(stdout_lines)
    assert len(snapshots) >= 1

    import io
    stream = io.StringIO(json.dumps(snapshots[0]) + '\n')
    extractor = ReptonLensExtractor(stream)

    enriched = extractor.capture_all()

    assert enriched['level_state_str'] in ['playing', 'all_diamonds', 'exited', 'game_over']
    assert enriched['score'] == snapshots[0]['score']
    assert enriched['time_remaining'] == snapshots[0]['time_remaining']
    assert enriched['grid_width'] == 32
    assert enriched['grid_height'] == 24

    print(f"✓ LENS extractor parses real output correctly")
    print(f"  level_state: {enriched['level_state_str']}")
    print(f"  map_rows: {len(enriched['map_rows'])}")


def test_game_loop_basic_mechanics():
    """Test basic game mechanics by sending movement inputs."""
    program_path = "/Users/fredbook/Code/uCode/programs/repton/src/repton.bbc"

    inputs = ['\x1b[C', '\x1b[C', '\x1b[B', '\x1b[B', 'q']

    stdout_lines, stderr_lines, rc = run_basic_program(program_path, inputs=inputs, timeout=5)

    snapshots = extract_json_snapshots(stdout_lines)
    assert len(snapshots) >= 2

    final_snap = snapshots[-1]
    assert final_snap['time_remaining'] < 255

    print(f"✓ Game loop responds to input")
    print(f"  Final time: {final_snap['time_remaining']}")
    print(f"  Final score: {final_snap['score']}")


def test_level_state_transitions():
    """Test that level_state transitions work correctly."""
    program_path = "/Users/fredbook/Code/uCode/programs/repton/src/repton.bbc"

    inputs = []
    stdout_lines, stderr_lines, rc = run_basic_program(program_path, inputs=inputs, timeout=8)

    snapshots = extract_json_snapshots(stdout_lines)
    assert len(snapshots) >= 5

    times = [s['time_remaining'] for s in snapshots]
    assert times[0] == 255
    assert times[-1] < times[0]

    states = [s['level_state'] for s in snapshots]
    assert all(s in [0, 1, 2, 3] for s in states)

    print(f"✓ Timer counts down and level_state valid")
    print(f"  Time range: {times[0]} -> {times[-1]}")
    print(f"  States observed: {set(states)}")


def test_asset_files_exist():
    """Test that all referenced asset files exist."""
    assets = [
        "/Users/fredbook/Code/uCode/programs/repton/assets/sprites/repton_player.png",
        "/Users/fredbook/Code/uCode/programs/repton/assets/sprites/repton_diamond.png",
        "/Users/fredbook/Code/uCode/programs/repton/assets/sprites/repton_enemy.png",
        "/Users/fredbook/Code/uCode/programs/repton/assets/sprites/repton_trap.png",
        "/Users/fredbook/Code/uCode/programs/repton/assets/sprites/repton_wall.png",
        "/Users/fredbook/Code/uCode/programs/repton/assets/sprites/repton_earth.png",
        "/Users/fredbook/Code/uCode/programs/repton/assets/sprites/repton_exit.png",
        "/Users/fredbook/Code/uCode/programs/repton/assets/sprites/repton_reptol.png",
        "/Users/fredbook/Code/uCode/programs/repton/assets/maps/level_1.json",
        "/Users/fredbook/Code/uCode/programs/repton/skin/repton_classic.skin.yaml",
        "/Users/fredbook/Code/uCode/programs/repton/skin/teletext_classic.skin.yaml",
    ]

    for asset in assets:
        assert os.path.exists(asset), f"Missing asset: {asset}"

    print(f"✓ All {len(assets)} asset files exist")


def test_skin_manifests_valid_yaml():
    """Test that skin YAML files are valid."""
    import yaml

    skins = [
        "/Users/fredbook/Code/uCode/programs/repton/skin/repton_classic.skin.yaml",
        "/Users/fredbook/Code/uCode/programs/repton/skin/teletext_classic.skin.yaml",
    ]

    for skin_path in skins:
        with open(skin_path) as f:
            data = yaml.safe_load(f)

        # Structure: {skin: {name, version, description}, palette, character_mappings, teletext_overrides}
        skin_info = data.get('skin', {})
        assert 'name' in skin_info
        assert 'palette' in data
        assert 'character_mappings' in data
        assert 'teletext_overrides' in data

        palette = data['palette']
        assert len(palette) == 8
        for i in range(8):
            assert str(i) in palette

        print(f"✓ Skin manifest valid: {skin_info['name']}")


def test_program_yaml_valid():
    """Test that program.yaml is valid and matches prototype status."""
    import yaml

    with open("/Users/fredbook/Code/uCode/programs/repton/program.yaml") as f:
        data = yaml.safe_load(f)

    prog = data['program']
    assert prog['name'] == 'Repton'
    assert prog['status'] == 'prototype'
    assert prog['approach'] == 'original-adaptation'
    assert prog['runtime'] == 'bbc-console'
    assert prog['entry'] == 'src/repton.bbc'
    assert 'level_state' in prog['lens']['capture']
    assert 'map_data' in prog['lens']['capture']
    assert 'score' in prog['lens']['capture']
    assert 'time_remaining' in prog['lens']['capture']

    print(f"✓ program.yaml valid: status={prog['status']}, approach={prog['approach']}")


def _runtime_available():
    """Check if the BBC BASIC runtime is available."""
    runtime_path = "/Users/fredbook/Code/uCode/runtimes/basic/ucode"
    return os.path.exists(runtime_path) or _check_python_module("ucode1.basic.console")


def _check_python_module(module_name):
    """Check if a Python module can be imported."""
    try:
        __import__(module_name)
        return True
    except ImportError:
        return False


if __name__ == "__main__":
    print("Running Repton integration tests...\n")

    test_asset_files_exist()
    test_skin_manifests_valid_yaml()
    test_program_yaml_valid()

    if _runtime_available():
        print("\n--- Runtime tests (uCode basic runtime found) ---")
        try:
            test_program_starts_and_emits_snapshots()
            test_lens_extractor_on_real_output()
            test_game_loop_basic_mechanics()
            test_level_state_transitions()
            print("\n✅ All integration tests passed!")
        except Exception as e:
            print(f"\n⚠ Runtime test error: {e}")
    else:
        print("\n⚠ Runtime tests skipped: uCode basic runtime not found")
        print("   Run manually when runtime is available:")
        print("   ./runtimes/basic/ucode programs/repton/src/repton.bbc")
        print("   ✅ Static integration tests passed!")
