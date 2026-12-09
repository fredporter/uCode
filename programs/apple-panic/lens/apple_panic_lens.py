"""Apple Panic LENS extractor.

Captures arcade game state: level, score (16-bit), lives,
enemy count, hole state.

Delegates to ApplePanicStateLens which parses the JSON snapshot
printed by PROClens_snapshot in the BASIC program.
"""

import os
import sys
from typing import Any, Dict

try:
    from .apple_panic_state_lens import ApplePanicStateLens
except ImportError:  # pragma: no cover - standalone spec-loading path in gridcore_adapter
    _here = os.path.dirname(os.path.abspath(__file__))
    if _here not in sys.path:
        sys.path.insert(0, _here)
    from apple_panic_state_lens import ApplePanicStateLens


class ApplePanicLensExtractor:
    def __init__(self, emu=None):
        self._connector = ApplePanicStateLens(emu)

    def capture_all(self) -> Dict[str, Any]:
        return self._connector.capture_all()

    def is_snapshot(self, line: str) -> bool:
        return self._connector.is_snapshot(line)

    def parse_snapshot(self, line: str) -> Dict[str, Any]:
        return self._connector.parse_snapshot(line)