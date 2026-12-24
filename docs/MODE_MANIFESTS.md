# Mode manifests

How a host (MarkSmith, an MCP gateway, Sonic) discovers what each
uCode mode offers, without hard-coding mode knowledge. Ownership
and geometry live in [UCODE_MODES.md](UCODE_MODES.md); per-mode
authoring entries live in
[library/devices/](../library/devices/README.md). This page is the
discovery contract above both. Status at 2026-12-24: **proposed** —
the inventory below is measured, the uniform schema is not yet
implemented, and nothing here claims a running discovery surface.

## Measured inventory (2026-12-24)

Exactly one mode manifest exists in the tree:
`mode9/ucore-extension.json`, a host extension manifest with seven
fields — `id` (`ucode_plus`), `name`, `kind` (`tool`), `version`,
`description`, `optional` (`true`) and `api_prefix`
(`/api/vector`). No Mode 1 or Mode 7 manifest exists, and the
`code.grid.tools.list` discovery surface named in
[UCODE_MODES.md](UCODE_MODES.md) sequence step 4 appears nowhere
in code — only in that sequence note. Other `manifest.json` files
in the tree are different contracts and must not be conflated with
mode discovery: teletext edition manifests
([library/teletext/README.md](../library/teletext/README.md)),
font manifests, and archived seed-layer manifests.

What the one existing manifest cannot answer, and a discovery
consumer needs: which mode it is, its geometry registers, where
its code and library content live, which skills document it, and
whether a declared API prefix is actually served. A manifest that
cannot answer those forces every consumer to hard-code them —
exactly what discovery exists to prevent.

## Proposed uniform schema (`ucode.mode/1`)

One manifest per mode, at the mode's home root
(`mode1/`-equivalent homes are listed per mode in
[UCODE_MODES.md](UCODE_MODES.md) until a single root per mode is
settled), JSON, no comments, paths repo-relative:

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
  "homes": ["packages/gridcore/src/teletext", "mode7", "library/teletext"],
  "device": "library/devices/mode7-teletext.md",
  "skills": ["skills/teletext-page", "skills/teletext-graphics"],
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

## Validation (when implemented)

Extend the docs drift guard rather than adding a second checker:
every manifest parses as JSON, `id`s are unique, `mode` matches
its device entry, every named path exists, exactly one geometry
register is `default`, and geometry matches the device entry.
Until that lands, this page is the contract and the queue:

1. Add Mode 1 and Mode 7 manifests in the schema above; migrate
   `mode9/ucore-extension.json` by adding `schema`, `mode`,
   `geometry`, `homes` and `device` without changing its `id`.
2. Add the drift-guard rule and a negative test (a manifest
   naming a missing path must fail).
3. Serve `code.grid.tools.list` from the manifests; only then
   does sequence step 4 in [UCODE_MODES.md](UCODE_MODES.md)
   close.
