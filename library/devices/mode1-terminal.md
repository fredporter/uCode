# Mode 1 — Terminal

The flat grid surface: grid algebra core, cell/layer model, code
addressing, terminal widgets and the BBC BASIC bridge
([docs/UCODE_MODES.md](../../docs/UCODE_MODES.md)).

## Geometry

- Live default: **48x27**, the exact square-register 16:9 surface
  (Delivery Sprint 2 decision D3; `TERMINAL_COLS`/`TERMINAL_ROWS` in
  `packages/gridcore/src/buffer/cell.ts`).
- Historical **80x24** survives only as
  `LEGACY_TERMINAL_COLS`/`LEGACY_TERMINAL_ROWS` for callers that
  explicitly opt in.
- The Python PTY (`ucode_runtime/terminal_runtime.py`) starts at
  **40x25** as its intentional pre-resize winsize; the client resize
  drives it to 48x27. Content must not assume the PTY size is final.

## Homes in this repo

- `packages/gridcore` — cell/layer model and terminal surface.
- `ucode_runtime/` — Python runtime, BASIC/BBCSDL bridges, offline
  terminal.
- `runtimes/basic/` — BBC BASIC console, examples and lessons;
  `runtimes/amos/` — AMOS runtime.
- `programs/` — catalogued titles (see
  [catalogue.json](../catalogue.json) and
  [programs/README.md](../../programs/README.md)).

## Authoring notes

- Cells carry char, fg/bg, bold, blink, mosaic, double-height and
  double-width halves, and a concealed flag (`GridCell`); author
  against the cell model, not against escape sequences.
- ANSI and BBC VDU sequences are a byte protocol at the stream
  boundary only (surface contract `ansi-vdu-byte-protocol` in
  `packages/gridcore/src/interaction/surface-contract.ts`).
- Capsule titles (NetHack, Repton, Elite, Eamon, uConstruct) are
  host-owned runtimes behind the RuntimeBridge command surface;
  GridCore supplies the shared character/input vocabulary, never a
  capsule renderer.
