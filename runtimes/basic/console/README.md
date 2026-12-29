# BBC BASIC Console Runtime

The GridCore Terminal launches the official BBC BASIC Console Mode executable
from Sonic Depot. The macOS ARM64 artifact ID is
`bbcbasic-console-darwin-arm64-6c302988`; the Linux x86_64 artifact ID is
`bbcbasic-console-linux-x86_64-6c302988` (upstream `console/linux` target,
built 2026-12-29; hashes pinned in `ucode_runtime/basic_depot.py`). The resolver checks the target
profile, file size, executable permission, and SHA-256 before launch.
`SONIC_DEPOT_ROOT` selects a Depot, with `~/Code/Depot` as the default.

The retained build uses the upstream `console/macm1` target at commit
`6c302988ee2a08c5f9a65fa3eb8e76bcacc6079f`. Provenance is recorded in the
global-knowledge distribution catalogue. Verify the retained file with
`sonic depot verify bbcbasic-console-darwin-arm64-6c302988 --depot ~/Code/Depot`.
Set `UCODE_TEST_DEPOT_BASIC=1` to run the real-engine acceptance test.
The interpreter executes as a native process under the current user.

The host exposes the installed language reference and capability inventory at
`GET /api/ucode/language`. BASIC syntax is validated by the native engine.
Vault and workflow language bridges are not registered; the inventory reports
these integrations as unavailable rather than supplying guessed keywords.

The Terminal transport accepts text input, integer resize dimensions from 1 to
512, and stop. Closing the connection stops the owned process. Leaving BASIC
closes the connection, and reconnecting creates a fresh in-memory program;
unsaved programs are not restored automatically. Startup failures release PTY
resources and never fall back to a shell.

Native acceptance covers `PRINT 83+7`, a numbered program with `LIST` and `RUN`,
and a fresh session. Compatibility shell tests are separate from the public
Terminal's language route.
