# GridSmith

Contained world-building agent for the live uCode monorepo: a Node.js CLI
toolkit for deterministic world building, consumed by host applications
through the Python bridge in this repository and the `gridsmith_api.py`
REST API in uCore.

## Scope

GridSmith is responsible for:

- creating and managing grid worlds under `workspaces/gridcore/`
- importing BASIC and AMOS-oriented world inputs into grid artifacts
- exposing CLI tool contracts that hosts adapt through owned APIs
- exporting grids as `uvox/1.0` (default) or `uvox/2` artifacts

It is not a replacement for GridCore or GridUI. It is the orchestration
layer for world-building on top of those packages. GridSmith grids use
80x24 defaults (a page grid); the pinned 80x96 layer canvas lives in
GridCore (`packages/gridcore/src/layers/layer-grid.ts`) and is not
redefined here.

## Status

Implemented baseline (16 tools registered in `GRIDSMITH_TOOLS`), plus the
[8410b] hardening pass: UVOX v2 export path, cwd-independent workspace
resolution, cross-process CLI grid persistence, a thin `GridSmith` facade
class, and CLI hardening (shebang, complete usage, clean JSON/number
errors). No new tools were added by the hardening pass.

## Tools (16)

`create_world`, `import_basic_program`, `import_amos_program`,
`create_grid`, `edit_cell`, `compose_layers`, `export_uvox`, `pathfind`,
`latlon_to_ucode`, `ucode_to_latlon`, `source_miner`, `lens_craft`,
`skin_weaver`, `command_scribe`, `inspire_engine`, `ucode_weaver`.

Free-function exports remain the primary API; the `GridSmith` class in
`src/index.ts` is a thin delegating facade over them.

## Commands

```bash
npm run build --workspace @udos/gridsmith
gridsmith tools list
gridsmith world create --name "My World" --type dungeon [--cols 80 --rows 24 --seed 42]
gridsmith world import-basic --program <file|code> --world-name "Name"
gridsmith world import-amos --program <file|code> --world-name "Name"
gridsmith grid create [--grid-id mygrid] [--cols 80 --rows 24]
gridsmith cell edit --grid-id mygrid --x 0 --y 0 [--layer 0] --char X --fg 7 --bg 0
gridsmith layers compose --grid-id mygrid [--layers 0,1,2]
gridsmith uvox export --grid-id mygrid --output output.uvox [--format v1|v2]
gridsmith path find --grid-id mygrid --start-x 0 --start-y 0 --end-x 10 --end-y 10 [--layer 0]
gridsmith location latlon-to-ucode --lat -33.8688 --lon 151.2093 --level 340
gridsmith location ucode-to-latlon --coord L340-0A0B-0000-0
gridsmith skill source-miner --source <path> [--language 6502] [--patterns *.asm] [--exclude test_*]
gridsmith skill lens-craft --miner-report <json> --module <name> [--output <path>]
gridsmith skill skin-weaver --assets <json> [--palette bbc_mode7] [--output <dir>]
gridsmith skill command-scribe --miner-report <json> --program <name> [--type adapt-source]
gridsmith skill inspire-engine --game <name> [--sources <json>] [--runtime bbc_basic_sdl] [--display teletext]
gridsmith skill ucode-weaver --gdd <json> --program <name> [--runtime bbc_basic_sdl] [--display teletext]
```

Run without an action to print usage. Invalid JSON input and non-numeric
numeric flags exit 1 with a single stderr line.

## Workspace roots

- Canonical: the repository `workspaces/gridcore/` (demo, dungeons,
  libraries). Resolution order: `GRIDSMITH_WORKSPACE_ROOT` env override,
  then the module-relative repository root, then the cwd fallback.
- Legacy: `agents/gridsmith/workspaces/gridcore/` holds artifacts written
  by older cwd-relative runs and importer tests; it is superseded by the
  canonical root and kept only for reference.

CLI grids persist as JSON under `<workspace>/grids/<id>.json` (the
`gridExport` shape written by world creation), so the
grid-create / cell-edit / uvox-export sequence works across separate
processes — which is how the Python bridge invokes the CLI.

## UVOX formats

- `uvox/1.0` is the default export format (unchanged wire shape).
- `--format v2` builds the v1 manifest, converts it via GridCore's
  `migrateUvoxV1ToV2`, and refuses to write output that fails
  `validateUvoxV2`. `--export-id` and `--created-at` pin the export
  identity for deterministic artifacts.

## Integration

- Python bridge: `runtimes/basic/bridge/gridsmith_bridge.py` (one
  subprocess per call; `export_uvox(..., fmt=...)` passes `--format`).
- In-repo dispatch stubs: `runtimes/basic/bridge/gridcore_adapter.py`
  (`_dispatch_gridsmith`, informational only).
- `gridsmith_api.py` lives in uCore and is outside this repository.
- External MCP reads are registered only by uCore's `udos-mcp` adapter;
  this package ships no MCP server.

## Verify

```bash
cd agents/gridsmith && npx tsc --noEmit && npx vitest run
python3 -m pytest tests/test_gridsmith_bridge.py tests/test_connector_roundtrip.py -q
```
