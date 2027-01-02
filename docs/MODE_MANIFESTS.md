# Mode manifests

How a host (MarkSmith, an MCP gateway, Sonic) discovers what each
uCode mode offers, without hard-coding mode knowledge. Ownership
and geometry live in [UCODE_MODES.md](UCODE_MODES.md); per-mode
authoring entries live in
[library/devices/](../library/devices/README.md). This page is the
discovery contract above both. Status at 2026-12-24: **manifests landed and
discovery served** — all three modes carry a `ucode.mode/1`
manifest, the drift guard validates them (R9), and
`scripts/code_grid_tools.py` answers `code.grid.tools.list` from
them (JSON on stdout; `--probe-base URL` probes a declared
`api_prefix`). A host embedding the surface calls the same
`list_tools()`; until a host does, the script is the surface.

## Measured inventory (2026-12-24)

Three manifests, one per mode:

| Mode | Manifest | id | kind |
| --- | --- | --- | --- |
| 1 | `packages/gridcore/mode.json` | `mode1` | `mode` |
| 7 | `mode7/mode.json` | `mode7` | `mode` |
| 9 | `mode9/ucore-extension.json` | `ucode_plus` | `tool` |

Mode 1 has no single root yet, so its manifest lives at its first
home (`packages/gridcore`, per [UCODE_MODES.md](UCODE_MODES.md));
Mode 7's lives at `mode7/`; Mode 9 keeps its host-extension file
and id, migrated in place with `schema`, `mode`, `surface`,
`geometry`, `homes`, `device` and `skills` added — its
`api_prefix` (`/api/vector`) and `optional: true` are unchanged.
The `code.grid.tools.list` discovery surface named in
[UCODE_MODES.md](UCODE_MODES.md) sequence step 4 is served by
`scripts/code_grid_tools.py`; measured on this tree it lists
Mode 1 and Mode 7 `available` (homes present, no `api_prefix`)
and Mode 9 `declared` (`/api/vector` unprobed).
Other `manifest.json` files in the tree are different contracts
and must not be conflated with mode discovery: teletext edition
manifests ([library/teletext/README.md](../library/teletext/README.md)),
font manifests, and archived seed-layer manifests.

## Uniform schema (`ucode.mode/1`)

One manifest per mode, at the paths in the inventory table
above, JSON, no comments, paths repo-relative. Mode 7 as
shipped:

```json
{
  "schema": "ucode.mode/1",
  "id": "mode7",
  "mode": 7,
  "name": "Mode 7 — Teletext",
  "kind": "mode",
  "version": "0.1.0",
  "description": "Broadcast-page surface: reading, classic and authored registers.",
  "geometry": [
    { "register": "reading", "columns": 74, "rows": 25, "default": true },
    { "register": "classic", "columns": 40, "rows": 25 },
    { "register": "authored", "columns": 80, "rows": 24 }
  ],
  "homes": ["packages/gridcore/src/teletext", "packages/viewport-renderer",
            "mode7", "library/teletext"],
  "device": "library/devices/mode7-teletext.md",
  "skills": ["skills/teletext-page", "skills/teletext-graphics",
             "skills/gridcore-recipe", "skills/gridcore-page"],
  "optional": false
}
```

Field rules:

- `schema`, `id`, `mode`, `name`, `kind`, `version` and
  `description` are required. `id` is stable and unique across
  modes; `mode` is the number (1, 7 or 9), never a generation
  name.
- `geometry` lists every register the mode authors against, with
  exactly one `default`. Registers are copied from the device
  entry, never invented in the manifest: Mode 1 is 48x27 live
  (80x24 legacy, 40x25 PTY pre-resize), Mode 7 is 74x25 / 40x25 /
  80x24, Mode 9 is voxel/vector with a 40x25 teletext trace
  export — for Mode 9, `geometry` carries the trace register and
  a `surface: "voxel"` note rather than pretending a fixed grid.
- `homes`, `device` and `skills` are repo-relative paths that
  must exist at the manifest's commit. A path that does not exist
  fails validation; it is never shipped as a promise.
- `api_prefix` is optional and is declared only when a host
  actually serves it (Mode 9's `/api/vector` today). Declaring a
  prefix no server answers is a false capability — the same
  honesty rule the library catalogue applies to titles
  ([library/catalogue.md](../library/catalogue.md)).
- `optional: true` means a host may run without the mode
  (Mode 9 today); it does not mean the manifest may be stale.

## Discovery contract

`code.grid.tools.list` returns the three mode manifests verbatim,
plus per-mode `status`: `available` only when the mode's homes
exist and any declared `api_prefix` answers, otherwise
`declared` (manifest present, surface not proven) or `absent`
(no manifest). Consumers render `declared` as planned, never as
working — a manifest declares, it does not prove. This mirrors
the catalogue's verified/enhanced/research split: discovery must
not upgrade a claim by listing it.

## Validation

Implemented as drift-guard rule R9
(`scripts/check_docs_drift.py`, `check_mode_manifests`): every
manifest parses as JSON, required fields are present, `schema`
is `ucode.mode/1`, `id`s and `mode`s are unique with mode in
{1, 7, 9}, every named `homes`/`device`/`skills` path is
repo-relative and exists, exactly one geometry register is
`default`, and each register's `COLSxROWS` appears in its device
entry — so geometry cannot drift from the authoring entry
silently. A negative test covers a manifest naming a missing
path and a double default (`tests/test_docs_drift.py`).

Remaining queue:

1. ~~Add Mode 1 and Mode 7 manifests; migrate
   `mode9/ucore-extension.json`.~~ Done 2026-12-24 (above).
2. ~~Add the drift-guard rule and a negative test.~~ Done
   2026-12-24 (R9, above).
3. ~~Serve `code.grid.tools.list` from the manifests.~~ Done
   2026-12-24 (`scripts/code_grid_tools.py`, pinned by
   `tests/test_code_grid_tools.py`); sequence step 4 in
   [UCODE_MODES.md](UCODE_MODES.md) closes. Remaining host work:
   MarkSmith/MCP embedding the surface, and probing Mode 9's
   `/api/vector` on a running host before it reads `available`.
