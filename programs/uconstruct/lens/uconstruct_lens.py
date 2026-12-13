"""uConstruct LENS extractor.

The printed-snapshot extractor: ``uconstruct.bbc`` prints one JSON snapshot
line per frame from ``PROClens_snapshot`` and the console path reads that
back. This class returns the fixed starting-state dict until a snapshot is
parsed; it observes no editor memory.
"""

from typing import Any, Dict


class UconstructLensExtractor:
    def __init__(self, emu=None):
        self._emu = emu

    def capture_all(self) -> Dict[str, Any]:
        return {
            "cursor": [0, 0],
            "selected_tile": 6,  # floor
            "saved": 0,
            "map": [0] * 225,
            "cost_total": 0,
        }