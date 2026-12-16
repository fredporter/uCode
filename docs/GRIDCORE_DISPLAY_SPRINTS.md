# uCode — Runtime & GridCore/Display Sprint Series

**Status:** Historical implementation record; completion claim superseded by
`GRIDCORE_COMPLETION_MACRO_SPRINTS.md` (2026-08-27); see the successor
crosswalk below.
**Started:** 2026-08-14
**Goal:** Advance uCode from its current state to a fully working runtime and
GridCore/display system, with every tab fully functional and wired up.

## Successor crosswalk — superseded, do not execute

This record is historical: do not re-execute Sprint 0–7 below. The active
roadmaps are `GRIDCORE_COMPLETION_MACRO_SPRINTS.md` (Macro A–D; "Active
source of truth" and completion gates), `UCODE_DELIVERY_SPRINTS_2026.md`
(Delivery Sprint 0–11; active implementation sequence),
`GRIDCORE_INTERACTION_AND_CHARACTER_SPRINTS.md` (Interaction B0, F1–F5;
detailed frontend plan, grouped by Macro), and
`UCODE_UNIFIED_SURFACE_SPRINTS.md` (Unified Sprint 0–4; maintainer-approved
surface brief). Where they conflict, the Macro doc controls delivery order
and completion claims; conflicts owned by the successor docs (for example
Teletext geometry) are recorded below, not resolved here.

| Historical sprint | Code evidence in this repo | Successor |
| --- | --- | --- |
| Sprint 0 — Foundation | `packages/gridcore/src/buffer/convert.ts` (`gridToBuffer`/`bufferToGrid`/`cellToBuffer`/`bufferCellToCell`); `test/convert.test.ts` round-trips. Canonical attribute names are `blink`/`dh`/`dw`/`concealed` in `geometry/cell.ts` and `buffer/cell.ts` (`dw`/`concealed` added additively by CP1 of the successor pass, 2026-12-16); the `flash`/`doubleHeight` wording below survives only as local state in `teletext/control.ts`. | Delivery Sprint 0 (architecture and drift guard) |
| Sprint 1 — Runtime bridge | `bridge/runtime-bridge.ts` `loadTeletextPage()` delegates to `bridge/python-process-bridge.ts` `teletextPage()`. **Residual audit (2026-12-14, at `9f90153`):** Python `teletext_page` RPC ✅ real (pages 100/400/888 generated, unknown → null); TS process bridge ✅ live (`dispatch`/`teletext_page`/`session_reset`/`grid_state` over one `SessionState`); `RuntimeBridge` mode ❌ stuck at `in-process` in process mode, no `'process'` member; process→loader fallback ❌ masked (null page hid injected loader); dead-process dispatch ❌ unready subprocess still held as owner; failed WS connect ❌ leaked half-open socket; no `RuntimeBridge`-level integration test ❌. **Residuals closed (2026-12-14, Sprint 1 — Runtime bridge: real dispatch):** `BridgeMode` gains `'process'` (`'mock'` kept as normalised legacy alias); `attachProcessBridge`/`stopProcessBridge` set mode truthfully; `loadTeletextPage` = live RPC → loader → null; `PythonProcessBridge.ping()/getDispatcher()` + `isReady()` exit-code check; `createProcessBridge` probes HELP and falls back cleanly (never throws) to the labelled local demo with `fallbackReason`; failed `connectWebSocket` clears the socket and restores in-process; `bridge.test.ts` + `bridge-python.test.ts` pin mode/fallback/session round-trips (21/21). This bounded audit does **not** revive the RPC bridge as the active roadmap — successor PTY/`ucode-session/1` and `TerminalTransport` remain the live dispatch owners; this card only makes the retained RPC bridge honest. | Delivery Sprint 1 / Interaction B0 / Unified Sprint 1 (`ucode-session/1` + BBCSDL); this RPC bridge is superseded, not to be rebuilt |
| Sprint 2 — Terminal | `terminal/ansi.ts`, `terminal/terminal-surface.ts`; the viewport host mounts a 42×27 terminal surface. **Residual audit (2026-12-14, at `5b81484`):** stream model ✅ (stateful chunk-split ANSI, VDU 17/31 subset, 1000-line scrollback, `preserveScrolledView`, history+completion); blink ✅ SGR 5/25 → `cell.blink` → `DOMViewport` `.ucode-blink` + reduced-motion still; role colours confined to the legacy `writeLine` shim (stream uses ANSI fg/bg) ✅; remote PTY real (`ucode_runtime/terminal_runtime.py` shell-first, `basic`/`QUIT` cycle, 120k backlog) ✅; local `defaultDispatcher` was a canned mock presented as real ❌ split; geometry drifted three ways (surface 80×24 default, live 48×27 D3, Python 40×25 pre-resize, contract 42×27) ❌; no `dw` field, VDU 13/28/29 skip-only ❌ (deferred). Suites at audit: gridcore terminal/bridge/transport 62/62 (baseline), viewport terminal-widget green, Python terminal 26/26, docs drift OK. **Residuals closed (2026-12-14, `[63722]`):** (T1) local dispatcher keep-and-label (`LOCAL_DEMO_VERBS`/`LOCAL_DEMO_LABEL`/`usesLocalDemoDispatcher()`; HELP says "(local demo)"; every verb pinned by the T1 inventory test; retire/wire stays `[e35fe]` narrow residual); (T2) geometry single-sourced at D3 48×27 (`DEFAULT_TERMINAL_COLS/ROWS`, transport mirror constants pinned equal; `TERMINAL_COLS/ROWS` 48/27, 80×24 kept as `LEGACY_TERMINAL_*` explicit opt-in; Python 40×25 annotated pre-resize; TabHost now uses the surface default); (T3) double-width probe-only deferral (VDU 28/29 arity-safe skip + no-`dw` cell tests pin the semantics; `dw` implementation deferred to a successor card — cell-contract extension, Q2); (T4) blink stream golden + role-colour confinement + DOM `.ucode-blink` proof; (T5) rendering-contract row corrected 42×27 → 48×27 with the host-font/atlas-deferred audit note; (T6) demo acceptance against the real `serve:terminal` host (48×27 session: shell cmd → `basic` → `PRINT 6*7` → `42` → `QUIT` → shell cmd, engine present; scrollback/clear no-resurrection pinned by goldens). Commits: `9816dbf` geometry/dispatch, `ccf30e8` blink/dw probes, this truth-up — an audit + bounded-residual round (`[63722]`), not a re-execution of this historical sprint. **Successor pass closed (2026-12-16, CP2/TRUTH-UP):** the T3/Q2 deferral is implemented — shared contract carries `dw` (`left`/`right`) and `concealed` additively; the Terminal stream stores wide graphemes (CJK/fullwidth/astral-emoji ranges in `isWideGrapheme`) as dw pairs and SGR 8/28 conceal→reveal; VDU 14 is consumed as the documented zero-param page-mode; VDU 13/28/29 window semantics remain arity-safe skips. Commits: `13fb6bb` contract, `baec389` terminal producers, `ed7075e` renderers, this truth-up. | Delivery Sprint 2, Macro B, Unified Sprint 1; the 80×24 geometry below is superseded |
| Sprint 3 — Teletext | `teletext/` (control, mosaic, reader modules); Interaction F2 is marked Complete in its sprint doc. **Residual audit (2026-12-14, at `66916cd`):** mosaic/flash/FASTEXT/subpages ✅ model + tests (gridcore teletext suites 82/82 at audit); the three atlas representations agree (seed JSON = `bedstead-atlas.ts` keys = `bedstead-pixels.ts` rows: 394 glyphs, 12×20, cell 24×40 @2×, sextants U+1FB00–1FB3B — the docs' "298" was stale, corrected in `TELETEXT_ARCHITECTURE.md`); `DOMViewport` reduced-motion caveat verified stale (media query present, F5 S0). Residuals: (1) `CanvasViewport.drawGrid` runs the mosaic branch before the blink check, so flash on a mosaic cell is invisible; (2) double-height stretches **both** halves (`scaleY=2`) instead of drawing the glyph once over two rows, bottom cell bg-only; (3) the live renderer is host-font `fillText` (sole occurrence in `src/`), contrary to the atlas-first rendering contract — geometry decision (tall 24×40 vs square 24) deferred to a successor card, not silently claimed. Noted gaps, not fixed: non-Bedstead characters (emoji/ZWJ, — · … → ≈) in upstream text fall through to the host font unchanged; `CONCEAL/REVEAL` remains a no-op (needs the `Cell` contract extension). **Residuals closed (2026-12-14):** (1) blink check now precedes the mosaic branch in `CanvasViewport.drawGrid` (mosaic+blink on/off-phase proven by test in `canvas-viewport.test.ts`); (2) double-height draws the glyph once stretched over two rows, bottom cell bg-only (dh-pair probe test; model unchanged); (3) atlas-first (`fillText` replacement) stays deferred to a successor card — it needs the tall-cell 24×40 vs square-24 geometry decision and touches overlay/pan-zoom math across widgets, so this card closes at model/text-golden level (F2 exit precedent). Commits: `c7c4de2` audit, `ce16798` mosaic-flash fix, `11c3555` double-height halves, this truth-up — an audit + bounded-residual round (`[11d1a]`), not a re-execution of this historical sprint. **Successor pass closed (2026-12-16, CP3/TRUTH-UP):** the noted `CONCEAL/REVEAL` gap is implemented — `interpretTeletextLine` carries per-cell `concealed` from CONCEAL onward (row-start reset per authentic MODE 7), `TeletextSurface` copies it through, and both viewports hide concealed ink as background while `dw` pairs draw stretched-left in Canvas; atlas-first (`fillText` replacement) remains the one open successor item (tall-cell geometry decision). Commits: `13fb6bb` contract, `ed7075e` teletext/viewport, this truth-up. | Delivery Sprint 3 (74×25) vs Unified decision 1 (80×25 wide + 40×25 classic) — conflict owned by those docs |
| Sprint 4 — Pixel | `pixel/pixel-editor.ts`, `pixel/pixel-buffer.ts` | Macro A (Complete, 2026-08-28), Delivery Sprint 5, Interaction F3. **Residual audit (2026-12-14, at `c7c6490`):** 24×24 sub-cell canvas ✅ (`PIXEL_WIDTH`/`PIXEL_HEIGHT`=24; variable dims incl. 24×40 teletext via `createPixelBuffer(fill,w,h)` and `SurfaceStore(pixelWidth/pixelHeight)`); brush/eraser ✅ (`PixelEditor.paint`/`erase`, drag-stroke coalescing `beginStroke`/`endStroke`; `PixelWidget` Paint/Erase tools, pointer + keyboard); colour picker ⚠️ 32-colour model (`PIXEL_COLOURS=32`, `PALETTE_PIXEL_32` with 0–7 MODE7-aligned) but the widget swatch row is 8 numeric swatches only, with no active indication — the Pick tool can select 8–31 with no visible active swatch; fill ✅ (`floodFill`/`fill`; widget Fill tool); undo/redo ✅ in `PixelEditor`'s own snapshot stacks (the historical “(GridEditor)” parenthetical is stale — no rewiring needed), but uncapped vs. the cap-100 parity of `GridEditor`/`LayerComposer.MAX_LAYER_HISTORY`; live preview ⚠️ (`SurfaceStore` syncs `PixelEditor→PixelAnimation`; `PixelWidget.refresh()` renders via `pixelBufferToGridBuffer→bufferToGrid→viewport.render`, onion skin/playback) but `refresh()` passes no dimensions, so any non-24×24 store renders at default 24×24 (wrong/truncated preview). Suites at audit: `packages/gridcore/test/pixel.test.ts` 21/21, `packages/viewport-renderer/test/editor-widgets.test.ts` 31/31, docs drift OK. **Residuals closed (2026-12-14):** `PixelWidget.refresh()` passes `editor.width/height` into `pixelBufferToGridBuffer` (non-24×24 stores preview at their own dims, proven by a 4×2 layout test); the 8-swatch MODE7 row now reflects `pixelEditor.getColor()` (`aria-pressed`/bold, name+hex `title`/`aria-label` from `PALETTE_PIXEL_32`) plus a `Colour:` readout carrying picked 8–31 identities; `PixelEditor` history capped at `MAX_PIXEL_HISTORY=100` on commit/undo/redo-push, stroke-coalesce and dirty/`markSaved` semantics proven unchanged under the cap. Commits: `08b2571` audit, `16d78b3` preview fix, `15a261a` colour active state, `c52910f` undo cap, this truth-up — an audit + residual round, not a re-execution of this historical sprint |
| Sprint 5 — Grid | `editor/GridEditor.ts` (snapshot undo) | Macro A (Complete, 2026-08-28), Delivery Sprint 5, Interaction F3. **Residual audit (2026-12-14, at `bd01359`):** place chars ✅ (`placeCharacter`/`placeText`, grapheme-safe); region fill ✅ (`fillRegion`/`floodFill`/`fillRect`/`drawRect`/`drawLine`); grid-line toggle ✅ (GridWidget → `CanvasViewport.setShowGridlines`); pan/zoom ✅ (wheel-anchor, keyboard `+/-`, pinch/pan); selection copy/cut/paste ✅; tile brush ⚠️ model only (`GridEditor.stamp()` via `overlayBuffer`, no GridWidget tool); selection move ⚠️ missing (Pixel has `moveSelection`, Grid did not); Delete-with-Select ⚠️ filled with an empty patch (consumed undo, cleared nothing). Suites at audit: `packages/gridcore/test/editor.test.ts` 12/12, `packages/viewport-renderer/test/editor-widgets.test.ts` 30/30, docs drift OK. **Residuals closed (2026-12-14):** `GridEditor.moveSelection` + `clearSelectionRegion` (Pixel/Layer parity, clipped no-op moves carry no history); GridWidget Delete-with-Select now blanks the selection and `Move selection` lands its top-left on the keyboard cursor; tile-brush `stamp()` skip/clip/undo semantics proven by test (no new widget tool — clipboard paste remains the in-widget stamp path). Commits: `c98d8ef` audit, `e8d2490` gridcore model, `15d5a35` viewport widget, `d25aef7` tile-brush proof, this truth-up — an audit + residual round, not a re-execution of this historical sprint |
| Sprint 6 — Layer | `layers/LayerComposer.ts` (`createBaselineLayers`, 6 baseline buffers) | Macro A (Complete, 2026-08-28), Delivery Sprint 5, Interaction F3 |
| Sprint 7 — Tab host | `surface/surface-store.ts` (`SurfaceStore`, 5-tab `TABS`, `ucode-project-v1`); the viewport-renderer `TabHost` now mounts interactive Pixel/Grid/Layer widgets over the shared store (2026-12-10) — the uCore eight-tab Vue host remains the parity gap. Sprint 7 bounded residual landed 2026-12-14: tab semantics + `Ctrl/Cmd+1…5` shortcuts, opt-in `persistKey` autosave, and host-level proof tests (`packages/viewport-renderer/test/tab-host.test.ts`). | Unified Sprint 3 (eight-tab host, in uCore), Macro C, Delivery Sprint 5 |

The original Sprint 0–7 text follows unchanged, as the historical record.

## Scope

- **2 display modes:** Terminal, Teletext
- **3 editing tabs:** Pixel, Grid, Layer
- **Runtime:** real (non-mock) BASIC/ucode1 command dispatch over the Python bridge
- **Renderer:** pixel-perfect MODE7/G0 teletext + terminal rendering per
  `docs/GRIDUI_RENDERING_CONTRACT.md`

## Out of scope (notated in uCode2 repo)

- Minecraft / 3D lift / uCode2+ bridge work. Notated at
  `~/Code/uCode2/multimedia/docs/MINECRAFT_BRIDGE_PLAN.md`.

## Sprint sequence

### Sprint 0 — Foundation: unify the grid/cell model

- Reconcile `geometry/Cell` and `buffer/BufferCell` so they share one attribute
  shape (char/fg/bg/bold/flash/doubleHeight/doubleWidth/mosaic/width).
- Add `gridToBuffer` / `bufferToGrid` conversion so the Map-based `Grid`
  (surfaces) and 2D `GridBuffer` (editors) interoperate.
- Acceptance: one attribute contract; conversion round-trip tests; all tests pass.

### Sprint 1 — Runtime bridge: real dispatch

- Wire `RuntimeBridge.loadTeletextPage()` to the Python `teletext_page` RPC.
- Unify in-process / websocket / process modes with clean fallback + session state.
- Acceptance: CEEFAX/GRID/VAULT etc. return real runtime output; bridge tests pass.

### Sprint 2 — Display tab: Terminal

- Real ucode1 dispatch, VDU/ANSI parsing, scrollback, history, role colours,
  double-width/height, blink; pixel-perfect 80x24 / 40x25 zero-gap rendering.
- Acceptance: every dispatcher command maps to real output; terminal tests + demo.

### Sprint 3 — Display tab: Teletext

- G0 bitmap pipeline (Bedstead 12×20, atlas-first), 2x3 mosaic, double-height,
  flash/hold timer, FASTEXT colour links, page stack, sub-pages.
- Acceptance: rendering-contract checklist passes; zero-gap + correct mosaic + flash.

### Sprint 4 — Editing tab: Pixel

- Sub-cell (24x24) pixel editor: brush/eraser, colour picker (MODE7 8-colour),
  fill, undo/redo (GridEditor), live preview.
- Acceptance: draw/undo/redo/pick/render.

### Sprint 5 — Editing tab: Grid

- Character/tile editor: place chars, tile brush, selection + copy/paste/move,
  region fill, grid-line toggle, pan/zoom.
- Acceptance: char placement, selection ops, clipboard, consistent with GridEditor.

### Sprint 6 — Editing tab: Layer

- Layer editor over LayerComposer: 6 baseline layers (terrain, details,
  foreground, lighting, collision, entities), CRUD/reorder/visibility/opacity/
  blend/merge/lock, per-layer buffers, composition preview.
- Acceptance: full layer CRUD + composition renders top-down.

### Sprint 7 — Integration & hardening: the tab host

- Tabbed embeddable host (Terminal, Teletext, Pixel, Grid, Layer), shared store,
  cross-tab wiring (CEEFAX -> Teletext, edit -> live display), keyboard
  shortcuts, localStorage persistence, pixel/Playwright audit, docs round.
- Acceptance: all 5 tabs switch + share state; full build + test pass.

## Conventions

- Sprint files in `.tasker/sprint-YYYY-MM-DD.yaml`; cumulative items in
  `.tasker/dev-flow.yaml`.
- Update `devlog.yaml` each round; archive completed plans to `docs/archive/`;
  bump versions.
- Short ASCII commit messages; focused, test-backed diffs.
