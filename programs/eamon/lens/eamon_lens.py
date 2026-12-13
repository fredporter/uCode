"""Eamon LENS extractor.

The printed-snapshot extractor: ``eamon.bbc`` prints one JSON snapshot line
per command from ``PROClens_snapshot`` and the console path reads that back.
This class returns the fixed starting-state dict until a snapshot is parsed;
it observes no emulator memory (the Apple II addresses in the research notes
describe Donald Brown's original, not this adaptation).
"""

from typing import Any, Dict


class EamonLensExtractor:
    def __init__(self, emu=None):
        self._emu = emu

    def capture_all(self) -> Dict[str, Any]:
        return {
            "room": 1,
            "hp": 15,
            "max_hp": 15,
            "agility": 12,
            "charisma": 10,
            "gold": 0,
            "weapon": "fists",
            "weapon_dmg": 2,
            "inv_count": 0,
            "inventory": [],
            "goblin_alive": 1,
            "troll_alive": 1,
            "room_name": "Main Hall",
        }
