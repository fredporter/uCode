#!/usr/bin/env python3
"""
Unit tests for Repton LENS Extractor.

Tests the BBC BASIC JSON snapshot parsing functionality.
"""

import json
import io
import sys
sys.path.insert(0, "/Users/fredbook/Code/uCode/programs/repton/lens")

from repton_lens import ReptonLensExtractor


def test_basic_snapshot_parsing():
    """Test parsing a valid JSON snapshot line."""
    json_line = '{"level_state":0,"map_data":"################\\n#................#\\n################","score":100,"time_remaining":200}\n'
    stream = io.StringIO(json_line)
    extractor = ReptonLensExtractor(stream)

    snap = extractor.capture_all()

    assert snap["level_state"] == 0
    assert snap["level_state_str"] == "playing"
    assert snap["score"] == 100
    assert snap["time_remaining"] == 200
    assert snap["map_data"] == "################\n#................#\n################"
    assert len(snap["map_rows"]) == 3
    assert snap["grid_width"] == 32
    assert snap["grid_height"] == 24
    print("✓ test_basic_snapshot_parsing passed")


def test_all_level_states():
    """Test all four level_state values map correctly."""
    state_map = {
        0: "playing",
        1: "all_diamonds",
        2: "exited",
        3: "game_over"
    }

    for state_num, state_str in state_map.items():
        json_line = f'{{"level_state":{state_num},"map_data":"","score":0,"time_remaining":100}}\n'
        stream = io.StringIO(json_line)
        extractor = ReptonLensExtractor(stream)

        snap = extractor.capture_all()
        assert snap["level_state"] == state_num
        assert snap["level_state_str"] == state_str

    print("✓ test_all_level_states passed")


def test_property_accessors():
    """Test the property accessors match program.yaml lens.capture keys."""
    json_line = '{"level_state":1,"map_data":"#\\n.#\\n..","score":250,"time_remaining":150}\n'
    stream = io.StringIO(json_line)
    extractor = ReptonLensExtractor(stream)

    assert extractor.level_state == "all_diamonds"
    assert extractor.map_data == "#\n.#\n.."
    assert extractor.score == 250
    assert extractor.time_remaining == 150
    assert extractor.grid_width == 32
    assert extractor.grid_height == 24
    print("✓ test_property_accessors passed")


def test_empty_input_returns_defaults():
    """Test that empty input returns safe defaults."""
    stream = io.StringIO("")
    extractor = ReptonLensExtractor(stream)

    snap = extractor.capture_all()

    assert snap["level_state"] == 0
    assert snap["level_state_str"] == "playing"
    assert snap["score"] == 0
    assert snap["time_remaining"] == 255
    assert snap["map_data"] == ""
    print("✓ test_empty_input_returns_defaults passed")


def test_skips_non_json_lines():
    """Test that non-JSON lines (game text output) are skipped."""
    input_text = """GAME START
Score: 0
{"level_state":0,"map_data":"#","score":10,"time_remaining":254}
RENDER FRAME 2
{"level_state":0,"map_data":"#","score":20,"time_remaining":253}
"""
    stream = io.StringIO(input_text)
    extractor = ReptonLensExtractor(stream)

    snap1 = extractor.capture_all()
    assert snap1["score"] == 10

    snap2 = extractor.capture_all()
    assert snap2["score"] == 20

    print("✓ test_skips_non_json_lines passed")


def test_map_data_parsing():
    """Test map_data is correctly split into rows."""
    map_data = "################\n#................#\n#....*....E......#\n################"
    json_line = f'{{"level_state":0,"map_data":{json.dumps(map_data)},"score":0,"time_remaining":255}}\n'
    stream = io.StringIO(json_line)
    extractor = ReptonLensExtractor(stream)

    snap = extractor.capture_all()

    assert len(snap["map_rows"]) == 4
    assert snap["map_rows"][0] == "################"
    assert snap["map_rows"][1] == "#................#"
    assert snap["map_rows"][2] == "#....*....E......#"
    assert snap["map_rows"][3] == "################"
    print("✓ test_map_data_parsing passed")


def test_multiple_snapshots_stream():
    """Test reading multiple snapshots from a stream."""
    lines = [
        '{"level_state":0,"map_data":"#","score":10,"time_remaining":250}\n',
        '{"level_state":0,"map_data":"#","score":20,"time_remaining":249}\n',
        '{"level_state":1,"map_data":"#","score":30,"time_remaining":248}\n',
    ]
    stream = io.StringIO("".join(lines))
    extractor = ReptonLensExtractor(stream)

    snap1 = extractor.capture_all()
    assert snap1["score"] == 10

    snap2 = extractor.capture_all()
    assert snap2["score"] == 20

    snap3 = extractor.capture_all()
    assert snap3["score"] == 30
    assert snap3["level_state_str"] == "all_diamonds"

    print("✓ test_multiple_snapshots_stream passed")


if __name__ == "__main__":
    test_basic_snapshot_parsing()
    test_all_level_states()
    test_property_accessors()
    test_empty_input_returns_defaults()
    test_skips_non_json_lines()
    test_map_data_parsing()
    test_multiple_snapshots_stream()
    print("\n✅ All LENS extractor tests passed!")