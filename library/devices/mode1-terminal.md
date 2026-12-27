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

These three registers are the ones declared in the discovery
manifest `packages/gridcore/mode.json` (`ucode.mode/1`, live 48x27
marked default); drift-guard R9 checks the manifest geometry
against this entry, so a register change lands in both places or
not at all.

## Surface contract

How `TerminalSurface`
(`packages/gridcore/src/terminal/terminal-surface.ts`) behaves,
pinned by `packages/gridcore/test/terminal-surface.test.ts`:

- **Defaults:** no options opens 48x27
  (`DEFAULT_TERMINAL_COLS`/`DEFAULT_TERMINAL_ROWS`, the same values
  as `TERMINAL_COLS`/`TERMINAL_ROWS` in the cell model), prompt
  `OK>`, command history 100 entries, stream scrollback 1000
  lines. The historical 80x24 is an explicit
  `new TerminalSurface({ cols: 80, rows: 24 })` opt-in, never the
  silent default. Construction rejects `cols < 1` or `rows < 2` —
  the second row is not optional, because the last row is the
  prompt row in the legacy shim and output keeps only
  `rows - 1` visible lines above it.
- **Resize:** `resize(cols, rows)` floors its arguments and
  clamps to at least 1 column and 2 rows rather than throwing.
  Stream content is preserved but clamped to the new geometry:
  lines longer than the new width are truncated, the cursor
  column and the scrollback viewport offset are pulled back
  inside the new bounds, and the prompt row follows the new row
  count. Narrowing a surface therefore loses the right-hand
  cells of existing lines — reflow is not promised.
- **Bounds:** scrollback is a hard cap (decision D8), floored at
  1 line however small `scrollbackSize` is; older stream lines
  are evicted, and a reader scrolled up keeps reading the same
  lines while new output arrives. Command history is likewise
  capped at `historySize`.
- **Clear is local:** `clear()` empties the local view — output
  rows, stream lines, cursor and viewport — and never touches
  the PTY (decision D5). The next stream feed starts from an
  empty surface, not from resurrected pre-clear output.
- **Input is grapheme-safe:** one typed grapheme cluster is one
  input unit, so a combined accent or a ZWJ emoji stays intact;
  wide graphemes occupy a double-width left/right cell pair, and
  concealed (SGR 8) cells store the revealed form while
  renderers hide the ink.

At the PTY boundary the client `resize` message is stricter than
the surface: `ucode_runtime/terminal_runtime.py` accepts only
integer dimensions from 1 to 512 and rejects anything else with
an error message, leaving the winsize unchanged. A host that
resizes the surface must send the same geometry to the PTY, or
the program inside keeps wrapping at the old width.

Measured against the catalogue at 849f8f6: 9 of the 13 titles
declare the `bbc-console` runtime, including all 7 verified
titles, so Mode 1 is the only device with verified catalogue
content; the remaining titles are container, emulator or
tile-fixture runtimes (see [catalogue.md](../catalogue.md)).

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
