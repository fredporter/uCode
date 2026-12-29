"""Classic teletext sets index served to the reader surface."""

from ucode_runtime.teletext_sets import teletext_sets


def test_shipped_sets_indexed():
    payload = teletext_sets()
    assert payload["format"] == "ucode-teletext-sets/1"
    assert payload["setCount"] >= 35
    assert payload["pageCount"] >= 144
    names = {entry["name"] for entry in payload["sets"]}
    assert {"daybreak", "highland", "after-hours-classic"} <= names
    for entry in payload["sets"]:
        assert entry["pages"] == sorted(entry["pages"])
        assert entry["baseUrl"].endswith(entry["name"])
